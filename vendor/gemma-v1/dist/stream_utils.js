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
import { BlobDataStreamWrapper } from './blob_data_stream_wrapper.js';
import { getDefaultModelCache } from './model_cache/cache_api_model_cache.js';
import { reportProgress, withModel } from './model_cache/model_loader.js';
import { resolveModelUrl } from './model_cache/model_source.js';
import { ReadableStreamDataStreamWrapper, toError, toNumber } from './readable_stream_data_stream_wrapper.js';
import { unwrapWasmResult } from './wasm_binding_types.js';
/**
 * Converts a model source (URL string, `ModelSource`, Blob, or ReadableStream)
 * into a ReadableStream. `hf://` URIs must be resolved first, with
 * `resolveModelInput()`.
 */
export async function modelToStream(model) {
    if (model instanceof ReadableStream) {
        return model;
    }
    if (model instanceof Blob) {
        return model.stream();
    }
    const source = typeof model === 'string' ? { url: model } : model;
    const init = { credentials: 'same-origin' };
    if (source.accessToken) {
        init.headers = { 'Authorization': `Bearer ${source.accessToken}` };
    }
    const response = await fetch(resolveModelUrl(source.url), init);
    if (!response.ok) {
        throw new Error(`Failed to fetch model file from ${source.url}`);
    }
    return response.body;
}
/**
 * Wraps a data stream wrapper to fail reads once `signal` is aborted, and to
 * report how many bytes have been read.
 */
class MonitoredDataStreamWrapper {
    wrapper;
    signal;
    onRead;
    abortListeners = new Set();
    constructor(wrapper, signal, onRead) {
        this.wrapper = wrapper;
        this.signal = signal;
        this.onRead = onRead;
    }
    readAndDiscard(destAddress, offset, count) {
        return this.read(() => this.wrapper.readAndDiscard(destAddress, offset, count), count);
    }
    readAndPreserve(destAddress, offset, count) {
        return this.read(() => this.wrapper.readAndPreserve(destAddress, offset, count), count);
    }
    discard(offset, count) {
        return this.wrapper.discard(offset, count);
    }
    close() {
        for (const cleanup of this.abortListeners) {
            cleanup();
        }
        this.abortListeners.clear();
        this.wrapper.close();
    }
    async read(read, count) {
        const signal = this.signal;
        if (signal?.aborted) {
            this.wrapper.close();
            return { error: toError(signal.reason) };
        }
        let result;
        if (!signal) {
            result = await read();
        }
        else {
            let removeListener;
            const aborted = new Promise(resolve => {
                const onAbort = () => {
                    this.wrapper.close();
                    resolve({ error: toError(signal.reason) });
                };
                removeListener = () => {
                    signal.removeEventListener('abort', onAbort);
                    this.abortListeners.delete(removeListener);
                };
                this.abortListeners.add(removeListener);
                signal.addEventListener('abort', onAbort, { once: true });
            });
            const pendingRead = read();
            void pendingRead.catch(() => { });
            try {
                result = await Promise.race([pendingRead, aborted]);
            }
            finally {
                removeListener();
            }
            if (signal.aborted && !result.error) {
                this.wrapper.close();
                return { error: toError(signal.reason) };
            }
        }
        if (!result.error) {
            this.onRead?.(toNumber(count));
        }
        return result;
    }
}
/**
 * Creates a streaming Wasm `ModelAssets` from a model source (URL string,
 * `ModelSource`, Blob, or ReadableStream) and registers cleanup callbacks for
 * the underlying `ReadableStreamDataStream` and `ModelAssets`. Doesn't use the
 * model cache; see `withModelAssets()`.
 */
export async function createStreamingModelAssets(model, wasm, cleanup, options = {}) {
    const getWasmHeap = () => wasm.HEAPU8;
    let streamWrapper = model instanceof Blob ?
        new BlobDataStreamWrapper(model, getWasmHeap) :
        new ReadableStreamDataStreamWrapper(await modelToStream(model), getWasmHeap);
    if (options.signal || options.onRead) {
        streamWrapper = new MonitoredDataStreamWrapper(streamWrapper, options.signal, options.onRead);
    }
    const dataStream = wasm.ReadableStreamDataStream.create(streamWrapper);
    cleanup.add(() => {
        dataStream.delete();
        // C++ also closes the wrapper when it's done with the stream, but it may
        // still be holding a reference here.
        streamWrapper.close();
    });
    const modelAssets = unwrapWasmResult(wasm.ModelAssets.createStreaming(dataStream));
    const cleanupModelAssets = cleanup.add(() => {
        modelAssets.delete();
    });
    return { modelAssets, cleanupModelAssets };
}
/**
 * Creates a streaming Wasm `ModelAssets` for a model and runs `use` with it,
 * which should create the engine. Cleanup callbacks are registered like in
 * `createStreamingModelAssets()`. `hf://` URIs must be resolved first, with
 * `resolveModelInput()`.
 *
 * Models given by URL or `ModelSource` are read from the model cache if
 * they're in it, and stored in it otherwise (see `ModelLoadSettings`). The
 * model's lock is held while `use` runs, and this resolves once a downloaded
 * model has been stored. If `use` throws, the cache write is aborted.
 */
export async function withModelAssets(model, wasm, cleanup, settings, use) {
    const { signal, onModelLoadProgress } = settings;
    signal?.throwIfAborted();
    if (model instanceof Blob || model instanceof ReadableStream) {
        return use(await createStreamingModelAssets(model, wasm, cleanup, { signal }));
    }
    const cache = settings.modelCache === false ?
        undefined :
        settings.modelCache ?? getDefaultModelCache();
    const { result } = await withModel(model, {
        cache,
        persistentStorage: settings.persistentStorage,
        onProgress: onModelLoadProgress,
        signal,
    }, async ({ blob, stream }) => {
        if (!blob) {
            return use(await createStreamingModelAssets(stream, wasm, cleanup, { signal }));
        }
        let onRead;
        if (onModelLoadProgress) {
            const progress = {
                source: 'cache',
                cacheName: cache?.name,
                loadedBytes: 0,
                totalBytes: blob.size,
            };
            reportProgress(onModelLoadProgress, { ...progress });
            onRead = count => {
                progress.loadedBytes =
                    Math.min(progress.loadedBytes + count, blob.size);
                reportProgress(onModelLoadProgress, { ...progress });
            };
        }
        return use(await createStreamingModelAssets(blob, wasm, cleanup, { signal, onRead }));
    });
    return result;
}
//# sourceMappingURL=stream_utils.js.map