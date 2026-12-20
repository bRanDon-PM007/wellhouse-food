/**
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { getCacheEnvironment } from './environment.js';
import { parseHuggingFaceResolveUrl } from './hugging_face.js';
import { getCacheLockName, getModelLockName, getSectionLockName, tryWithLock, withLock } from './locks.js';
import { composeModelBlob, createUnkeyedSectionUrl, encodeBase64, getCachedModelInfo, getKeyFromManifestUrl, getManifestUrl, getSectionUrl, getSha256FromSectionUrl, isSectionUrl, isUnkeyedSectionUrl, MANIFEST_FORMAT, MANIFEST_VERSION, parseManifest } from './model_manifest.js';
import { getCacheKey, resolveModelUrl, toModelSource } from './model_source.js';
import { ModelStreamReader } from './model_stream_reader.js';
import { SectionHasher } from './section_hasher.js';
import { createMonitoredStream } from './stream_helpers.js';
/** Default name of the cache, and of the Storage Bucket that holds it. */
export const DEFAULT_MODEL_CACHE_NAME = 'litertlm-models';
/**
 * Free space to leave when caching a model. A write is skipped if it would
 * leave less than this much of the origin's quota.
 */
export const QUOTA_MARGIN_BYTES = 100 * 1024 * 1024;
/** Names of Storage Buckets for which persistence has been requested. */
const persistedBuckets = new Set();
/** Whether origin-level persistent storage has been requested on this page. */
let originStoragePersisted = false;
let defaultModelCache;
/** Resets the state kept for the page, for tests. */
export function resetModelCacheStateForTesting() {
    persistedBuckets.clear();
    originStoragePersisted = false;
    defaultModelCache = undefined;
}
class CacheApiModelCache {
    name;
    persistentStorage;
    opened;
    constructor(options) {
        this.name = options.cacheName ?? DEFAULT_MODEL_CACHE_NAME;
        this.persistentStorage = options.persistentStorage ?? true;
    }
    async get(source) {
        const { cache } = await this.open();
        const manifest = await readManifest(cache, getManifestUrl(getCacheKey(source)));
        if (!manifest ||
            (source.size !== undefined && manifest.size !== source.size) ||
            (source.sha256 !== undefined &&
                manifest.sha256?.toLowerCase() !== source.sha256.toLowerCase())) {
            return undefined;
        }
        const sections = [];
        for (const section of manifest.sections) {
            const blob = await readSection(cache, section.url);
            if (!blob || blob.size !== section.end - section.begin) {
                // A section is missing or incomplete. Treat the model as a miss, so
                // that it's downloaded and stored again.
                return undefined;
            }
            sections.push(blob);
        }
        return composeModelBlob(manifest, sections);
    }
    async getSections(sha256s) {
        const { cache } = await this.open();
        const index = await buildSectionIndex(cache);
        const sections = new Map();
        for (const sha256 of sha256s) {
            const url = index.get(sha256);
            const blob = url === undefined ? undefined : await readSection(cache, url);
            if (blob)
                sections.set(sha256, blob);
        }
        return sections;
    }
    async put(source, data, options = {}) {
        const { signal } = options;
        const size = source.size ?? (data instanceof Blob ? data.size : undefined);
        const input = data instanceof Blob ? data.stream() : data;
        // Lets the write be aborted, and makes sure a truncated stream is never
        // stored.
        const monitored = createMonitoredStream(input, {
            expectedSize: size,
        });
        const onAbort = () => {
            monitored.abort(signal?.reason);
        };
        let cache;
        let cleanedOrphans = false;
        let replacedUnusedSections = false;
        try {
            signal?.throwIfAborted();
            // Validate the source before opening the cache or reading the stream.
            const key = getCacheKey(source);
            const resolvedUrl = resolveModelUrl(source.url);
            signal?.addEventListener('abort', onAbort);
            ({ cache } = await this.open());
            // Reclaim unkeyed sections left behind by closed tabs before checking
            // quota, without blocking if another tab is currently writing.
            cleanedOrphans = await this.collectUnkeyedOrphans(cache);
            // Hold the cache's lock shared, so that garbage collection doesn't
            // delete sections this write stores before its manifest refers to them.
            const writer = new ModelWriter(cache, source, key, resolvedUrl, size, monitored.stream, signal);
            replacedUnusedSections = await withLock(getCacheLockName(this.name), 'shared', () => writer.write(), signal);
        }
        catch (e) {
            monitored.abort(e);
            throw e;
        }
        finally {
            signal?.removeEventListener('abort', onAbort);
        }
        if (replacedUnusedSections) {
            await this.collectGarbage(cache);
        }
        else if (!cleanedOrphans) {
            await this.collectUnkeyedOrphans(cache);
        }
        await this.requestPersistentStorage(options.persistentStorage ?? this.persistentStorage);
    }
    async list() {
        const { cache } = await this.open();
        const models = [];
        for (const request of await cache.keys()) {
            if (getKeyFromManifestUrl(request.url) === undefined)
                continue;
            const manifest = await readManifest(cache, request.url);
            // Skip entries this code doesn't understand, e.g. from a newer version.
            if (manifest)
                models.push(getCachedModelInfo(manifest));
        }
        return models;
    }
    async delete(source) {
        const key = typeof source === 'string' ? source : getCacheKey(source);
        const { cache } = await this.open();
        // Wait for loads of this model to finish, since deleting its sections
        // invalidates Blobs read from them.
        const deleted = await withLock(getModelLockName(key), 'exclusive', () => cache.delete(getManifestUrl(key)));
        if (deleted) {
            await this.collectGarbage(cache);
        }
        return deleted;
    }
    async clear() {
        const { cache } = await this.open();
        for (const request of await cache.keys()) {
            const key = getKeyFromManifestUrl(request.url);
            if (key === undefined)
                continue;
            // Wait for loads of this model to finish, since deleting its sections
            // invalidates Blobs read from them.
            await withLock(getModelLockName(key), 'exclusive', () => cache.delete(request.url));
        }
        await this.collectGarbage(cache);
    }
    /**
     * Deletes sections that no model refers to, e.g. the model just deleted, or
     * a download that was interrupted. Returns whether garbage collection ran.
     *
     * When `unkeyedOnly` is true, only `/section/u/` entries (which can't be
     * found again without a manifest) are deleted, keeping keyed
     * `/section/<sha256>` entries for partial download resumption.
     *
     * When `ifAvailable` is true, skips garbage collection and returns false if
     * another tab currently holds the cache lock (e.g. a write is in progress)
     * instead of waiting for it.
     */
    async collectGarbage(cache, options = {}) {
        const matchSection = options.unkeyedOnly
            ? isUnkeyedSectionUrl
            : isSectionUrl;
        const sweep = async () => {
            const keys = await cache.keys();
            if (!keys.some((request) => matchSection(request.url)))
                return;
            const referenced = new Set();
            for (const request of keys) {
                if (getKeyFromManifestUrl(request.url) === undefined)
                    continue;
                const response = await cache.match(request.url);
                // Another tab may have deleted this manifest since cache.keys().
                if (!response)
                    continue;
                const manifest = await parseManifestResponse(response);
                if (!manifest) {
                    // It may refer to sections in a way this code doesn't understand.
                    console.warn(`Not deleting unused model sections from the '${this.name}' ` +
                        `cache: it has an unknown entry at ${request.url}`);
                    return;
                }
                for (const section of manifest.sections) {
                    referenced.add(section.url);
                }
            }
            for (const request of keys) {
                if (matchSection(request.url) && !referenced.has(request.url)) {
                    await cache.delete(request.url);
                }
            }
        };
        if (options.ifAvailable) {
            return tryWithLock(getCacheLockName(this.name), 'exclusive', sweep);
        }
        await withLock(getCacheLockName(this.name), 'exclusive', sweep);
        return true;
    }
    /**
     * Opportunistically deletes unreferenced `/section/u/` entries left behind
     * by closed or crashed tabs, without blocking if another write is in
     * progress.
     */
    async collectUnkeyedOrphans(cache) {
        const keys = await cache.keys();
        if (!keys.some((request) => isUnkeyedSectionUrl(request.url))) {
            return true;
        }
        return this.collectGarbage(cache, { unkeyedOnly: true, ifAvailable: true });
    }
    open() {
        this.opened ??= this.openUncached().catch((e) => {
            // Try again next time.
            this.opened = undefined;
            throw e;
        });
        return this.opened;
    }
    async openUncached() {
        const { caches, storageBuckets } = getCacheEnvironment();
        if (storageBuckets) {
            try {
                // Persistence is requested after the first write instead of here.
                const bucket = await storageBuckets.open(this.name, {
                    durability: 'strict',
                });
                return { cache: await bucket.caches.open(this.name), bucket };
            }
            catch (e) {
                console.warn(`Failed to open the '${this.name}' Storage Bucket. Using the ` +
                    'default bucket instead.', e);
            }
        }
        if (!caches) {
            throw new Error('The Cache API is not available');
        }
        return { cache: await caches.open(this.name) };
    }
    /** Requests persistent storage, at most once per bucket or page. */
    async requestPersistentStorage(wanted) {
        if (!wanted)
            return;
        try {
            const { bucket } = await this.open();
            if (bucket?.persist) {
                if (persistedBuckets.has(this.name))
                    return;
                persistedBuckets.add(this.name);
                await bucket.persist();
            }
            else {
                if (originStoragePersisted)
                    return;
                originStoragePersisted = true;
                await getCacheEnvironment().storage?.persist?.();
            }
        }
        catch (e) {
            console.warn('Failed to request persistent storage', e);
        }
    }
}
/**
 * Returns the entry URLs of the cached sections, by SHA-256. A section stored
 * at `section/<sha256>` is preferred to one that a manifest maps to the same
 * SHA-256, so that models whose headers give their sections' hashes reuse
 * sections stored from models whose headers don't.
 */
async function buildSectionIndex(cache) {
    const keys = (await cache.keys()).map((request) => request.url);
    const urls = new Set(keys);
    const index = new Map();
    for (const url of keys) {
        const sha256 = getSha256FromSectionUrl(url);
        if (sha256 !== undefined)
            index.set(sha256, url);
    }
    for (const url of keys) {
        if (getKeyFromManifestUrl(url) === undefined)
            continue;
        const manifest = await readManifest(cache, url);
        for (const section of manifest?.sections ?? []) {
            if (!index.has(section.sha256) && urls.has(section.url)) {
                index.set(section.sha256, section.url);
            }
        }
    }
    return index;
}
/** Reads and validates a manifest, returning undefined if it's not valid. */
async function readManifest(cache, url) {
    const response = await cache.match(url);
    return response ? parseManifestResponse(response) : undefined;
}
async function parseManifestResponse(response) {
    try {
        return parseManifest(await response.json());
    }
    catch {
        return undefined;
    }
}
/** Returns a section entry's bytes, or undefined if it's not cached. */
async function readSection(cache, url) {
    const response = await cache.match(url);
    // Call blob() directly on the match. In Chrome, this returns a handle to the
    // data on disk without copying it, which reading response.body first would
    // prevent.
    return response?.blob();
}
/** Stores one model, for `CacheApiModelCache.put()`. */
class ModelWriter {
    cache;
    source;
    key;
    resolvedUrl;
    size;
    data;
    signal;
    reader;
    /** Unkeyed section entries this write created. */
    unkeyedUrls = new Set();
    index = new Map();
    constructor(cache, source, key, resolvedUrl, size, data, signal) {
        this.cache = cache;
        this.source = source;
        this.key = key;
        this.resolvedUrl = resolvedUrl;
        this.size = size;
        this.data = data;
        this.signal = signal;
    }
    async write() {
        try {
            return await this.writeUnsafe();
        }
        catch (e) {
            // Unkeyed entries can't be found again without a manifest, so don't
            // leave them behind. Keyed ones are kept for the next attempt.
            for (const url of this.unkeyedUrls) {
                await this.cache.delete(url).catch(() => { });
            }
            throw e;
        }
    }
    async writeUnsafe() {
        const reader = await ModelStreamReader.open(this.data, this.size);
        this.reader = reader;
        this.index = await buildSectionIndex(this.cache);
        await checkQuota(reader.header.length +
            reader.sections
                .filter((s) => !s.sha256 || !this.index.has(s.sha256))
                .reduce((sum, s) => sum + (s.endOffset - s.beginOffset), 0));
        const stored = [];
        for (const section of reader.sections) {
            stored.push(await this.writeSection(section));
        }
        // Read to the end, which also checks the size if it's known (see put()).
        const size = await reader.finish();
        const manifest = {
            format: MANIFEST_FORMAT,
            version: MANIFEST_VERSION,
            key: this.key,
            size,
            storedAt: new Date().toISOString(),
            header: encodeBase64(reader.header),
            sections: stored,
        };
        manifest.url = this.resolvedUrl;
        if (this.source.sha256 !== undefined) {
            manifest.sha256 = this.source.sha256.toLowerCase();
        }
        const hf = parseHuggingFaceResolveUrl(this.resolvedUrl);
        if (hf) {
            manifest.hfRepo = hf.repo;
            manifest.hfRevision = hf.revision;
            manifest.hfPath = hf.path;
        }
        const manifestUrl = getManifestUrl(manifest.key);
        const previous = await readManifest(this.cache, manifestUrl);
        this.signal?.throwIfAborted();
        await this.cache.put(manifestUrl, new Response(JSON.stringify(manifest), {
            headers: { 'Content-Type': 'application/json' },
        }));
        const newUrls = new Set(stored.map((s) => s.url));
        return previous?.sections.some((s) => !newUrls.has(s.url)) ?? false;
    }
    /** Stores a section, unless it's already cached. */
    async writeSection(section) {
        const { index, beginOffset: begin, endOffset: end } = section;
        const size = end - begin;
        if (section.sha256) {
            const sha256 = section.sha256;
            const stored = { index, begin, end, sha256, embeddedSha256: true };
            const cachedUrl = this.index.get(sha256);
            if (cachedUrl !== undefined &&
                (await this.hasValidCachedSection(cachedUrl, size))) {
                await this.reader.skipNextSection();
                return { ...stored, url: cachedUrl };
            }
            const url = getSectionUrl(sha256);
            // Another tab may store the same section at the same time.
            await withLock(getSectionLockName(sha256), 'exclusive', async () => {
                const existing = await readSection(this.cache, url);
                if (existing?.size === size) {
                    await this.reader.skipNextSection();
                }
                else {
                    // Keep any existing entry untouched if the incoming bytes fail
                    // verification (e.g. a header claiming a cached hash with a
                    // different section length).
                    await this.writeEntry(url, size, sha256, !existing);
                }
            }, this.signal);
            this.index.set(sha256, url);
            return { ...stored, url };
        }
        const url = createUnkeyedSectionUrl();
        this.unkeyedUrls.add(url);
        const sha256 = await this.writeEntry(url, size);
        const stored = { index, begin, end, sha256, embeddedSha256: false };
        const keyedUrl = getSectionUrl(sha256);
        let cachedUrl;
        if (await this.hasValidCachedSection(keyedUrl, size)) {
            cachedUrl = keyedUrl;
        }
        else {
            const indexedUrl = this.index.get(sha256);
            if (indexedUrl !== undefined &&
                indexedUrl !== keyedUrl &&
                (await this.hasValidCachedSection(indexedUrl, size))) {
                cachedUrl = indexedUrl;
            }
        }
        if (cachedUrl !== undefined) {
            // The same bytes are already cached. Keep only one copy.
            await this.cache.delete(url);
            this.unkeyedUrls.delete(url);
            return { ...stored, url: cachedUrl };
        }
        this.index.set(sha256, url);
        return { ...stored, url };
    }
    async hasValidCachedSection(url, expectedSize) {
        return (await readSection(this.cache, url))?.size === expectedSize;
    }
    /**
     * Writes the next `size` bytes to the entry at `url`, hashing them on the
     * way. Returns their SHA-256. If `expectedSha256` is given and doesn't
     * match, nothing is stored.
     */
    async writeEntry(url, size, expectedSha256, deleteOnError = true) {
        const hasher = await SectionHasher.create();
        let sha256;
        try {
            const body = await this.reader.streamNextSection({
                onPiece: (piece) => hasher.update(piece),
                beforeClose: () => {
                    sha256 = hasher.digestHex();
                    if (expectedSha256 !== undefined && sha256 !== expectedSha256) {
                        throw new Error(`A model section's SHA-256 is ${sha256}, but the model's ` +
                            `header says ${expectedSha256}`);
                    }
                },
            });
            // cache.put() only stores the entry once the whole body has been read,
            // and stores nothing if reading it fails, e.g. on a hash mismatch.
            await this.cache.put(url, new Response(body, {
                headers: {
                    'Content-Type': 'application/octet-stream',
                    'Content-Length': String(size),
                },
            }));
        }
        catch (e) {
            if (sha256 === undefined)
                hasher.delete();
            // Make sure nothing was stored, in case the entry was committed.
            if (deleteOnError) {
                await this.cache.delete(url).catch(() => { });
            }
            throw e;
        }
        return sha256;
    }
}
/**
 * Throws a QuotaExceededError if caching `size` bytes would leave less than
 * `QUOTA_MARGIN_BYTES` of the origin's quota.
 *
 * Writing the model would fail anyway, but only after the browser has
 * buffered it, which can take GBs of memory (e.g. Chrome Incognito's Cache
 * Storage is in memory), and after hashing it.
 */
async function checkQuota(size) {
    const { storage } = getCacheEnvironment();
    if (!storage?.estimate)
        return;
    const { quota, usage } = await storage.estimate();
    if (quota === undefined)
        return;
    const available = quota - (usage ?? 0);
    if (size + QUOTA_MARGIN_BYTES > available) {
        throw new DOMException(`Not enough storage to cache ${size} bytes of a model: ${available} ` +
            'bytes of quota left.', 'QuotaExceededError');
    }
}
/**
 * Creates a model cache that stores models with the Cache API, one entry per
 * `.litertlm` section, so that models share their identical sections.
 *
 * Where Storage Buckets are supported (Chromium), the cache is kept in its own
 * bucket, with the same name as the cache. A bucket has its own Cache Storage,
 * so models cached with `caches.open()` under the same name aren't found.
 *
 * Only Chromium (version 140 or later) reads cached models from disk on
 * demand. Firefox copies a cached model to a temporary file each time it's
 * read, and Safari holds it in memory, which is why `getDefaultModelCache()`
 * only caches models in Chromium.
 */
export function createCacheApiModelCache(options = {}) {
    return new CacheApiModelCache(options);
}
/**
 * Returns the model cache that LiteRT-LM uses unless told otherwise, or
 * undefined if models aren't cached by default.
 *
 * Models are only cached by default in browsers that support Storage Buckets
 * (Chromium), since other browsers can't read large cached models without
 * copying them. Elsewhere, pass a cache explicitly to cache models.
 */
export function getDefaultModelCache() {
    if (!getCacheEnvironment().storageBuckets)
        return undefined;
    defaultModelCache ??= createCacheApiModelCache();
    return defaultModelCache;
}
/**
 * Stores a model that the app already has, e.g. a local file the user picked
 * or a download from a Background Fetch, in a model cache. It's then loaded
 * from the cache like a downloaded model, given the same `model`.
 *
 * Models passed to LiteRT-LM as a `Blob` (including a `File`) or a stream are
 * never cached; this is the way to cache them.
 *
 * @param model The URL or source the model will be loaded with, which gives
 *     its cache key.
 * @param data The model file.
 */
export async function importModel(model, data, options = {}) {
    const cancelStream = () => {
        if (data instanceof ReadableStream) {
            void data.cancel().catch(() => { });
        }
    };
    const cache = options.cache ?? getDefaultModelCache();
    if (!cache) {
        cancelStream();
        throw new Error('No model cache is available. Pass one in the `cache` option.');
    }
    const source = toModelSource(model);
    let key;
    try {
        key = getCacheKey(source);
    }
    catch (e) {
        cancelStream();
        throw e;
    }
    let started = false;
    try {
        await withLock(getModelLockName(key), 'exclusive', () => {
            started = true;
            return cache.put(source, data, options);
        }, options.signal);
    }
    catch (e) {
        if (!started)
            cancelStream();
        throw e;
    }
}
//# sourceMappingURL=cache_api_model_cache.js.map