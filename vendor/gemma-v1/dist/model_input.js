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
import { isGpuModelFile, resolveHuggingFaceSource, selectModelFile } from './model_cache/hugging_face_selection.js';
import { toHuggingFaceUri } from './model_cache/index.js';
import { Backend } from './wasm_binding_types.js';
/**
 * Resolves a `hf://` URI to the file that `Engine.create()` would load for it,
 * pinned to the revision's current commit, without downloading the file.
 * Other inputs are returned unchanged.
 *
 * Use this e.g. to show which file will be loaded, or to download or cache a
 * model yourself. Loading the resolved model loads the same file even if the
 * revision moves later.
 */
export async function resolveModel(model, options = {}) {
    const { model: resolved, huggingFace } = await resolveModelInput(model, undefined, options.signal);
    return huggingFace ? { model: resolved, huggingFace } : { model: resolved };
}
/**
 * Resolves a `hf://` URI in a model input to a download URL for the default
 * file (see `ModelInput`). Other inputs are returned unchanged. `backend` is
 * the backend the user asked for, if any, which `checkBackend` checks the
 * model against.
 *
 * This makes network requests for `hf://` URIs, but doesn't use Wasm.
 */
export async function resolveModelInput(model, backend, signal) {
    signal?.throwIfAborted();
    const source = typeof model === 'string' ? { url: model } :
        model instanceof Blob || model instanceof ReadableStream ? undefined :
            model;
    if (!source?.url.startsWith('hf://')) {
        return { model, checkBackend: () => { } };
    }
    const { source: resolved, huggingFace, files } = await resolveHuggingFaceSource(source, { signal });
    return {
        model: resolved,
        huggingFace,
        checkBackend: resolvedBackend => {
            checkModelBackend(huggingFace, backend, resolvedBackend, files);
        },
    };
}
/**
 * Returns the model file in a Hugging Face repo that runs on a backend, to
 * suggest when the default file doesn't: a `-gpu.litertlm` file for
 * `Backend.GPU_ARTISAN`, and any other model file for other backends. Returns
 * undefined if there's none.
 */
export function findModelFileForBackend(files, repo, backend) {
    const gpu = backend === Backend.GPU_ARTISAN;
    return selectModelFile(files, repo, { filter: file => isGpuModelFile(file.path) === gpu })
        ?.file;
}
/**
 * Throws if a model loaded from a `hf://` URI resolved to a different backend
 * than the one the user asked for. An explicit backend is binding, so that a
 * model file meant for another backend isn't silently used instead.
 *
 * @param files The files at the top level of the repo, if the file was chosen
 *     from them. The error suggests the one that runs on `requested`.
 */
export function checkModelBackend(huggingFace, requested, resolved, files) {
    if (requested === undefined || requested === resolved)
        return;
    const { repo, revision, path } = huggingFace;
    const fileName = path.slice(path.lastIndexOf('/') + 1);
    const artisanVsGpu = resolved === Backend.GPU_ARTISAN && requested === Backend.GPU;
    const problem = artisanVsGpu ?
        `${fileName} requires Backend.GPU_ARTISAN, not Backend.GPU.` :
        resolved === Backend.GPU_ARTISAN ?
            `${fileName} only runs on WebGPU.` :
            resolved === undefined ?
                `${fileName} is not a ${getBackendName(requested)} model.` :
                `${fileName} is a ${getBackendName(resolved)} model.`;
    const target = artisanVsGpu ? 'Backend.GPU' : getBackendLabel(requested);
    const found = files && findModelFileForBackend(files, repo, requested);
    const alternative = found?.path === path ? undefined : found;
    if (alternative) {
        const uri = toHuggingFaceUri({ repo, revision, path: alternative.path });
        if (artisanVsGpu) {
            throw new Error(`${problem} Leave \`backend\` unset to use it, or load ${uri} to ` +
                'run on Backend.GPU (or to switch between CPU and GPU).');
        }
        const choice = isGpuModelFile(alternative.path) ?
            `To run on ${target}` :
            `To run on ${target}, or to switch between CPU and GPU`;
        throw new Error(`${problem} ${choice}, load ${uri} instead.`);
    }
    const repoUri = toHuggingFaceUri({ repo, revision });
    if (artisanVsGpu) {
        throw new Error(`${problem} Leave \`backend\` unset to use it, or load a ` +
            'Backend.GPU model file by giving its path in the URI, e.g. ' +
            `${repoUri}/<file>.litertlm.`);
    }
    throw new Error(`${problem} To run on ${target}, load a model file for it by giving ` +
        `its path in the URI, e.g. ${repoUri}/<file>.litertlm, or leave ` +
        '`backend` unset.');
}
/** Returns a backend's name for messages, e.g. 'CPU'. */
function getBackendLabel(backend) {
    return backend === Backend.CPU ? 'CPU' :
        backend === Backend.GPU ? 'GPU' :
            getBackendName(backend);
}
/** Returns a backend's name, e.g. 'Backend.GPU'. */
function getBackendName(backend) {
    const name = Object.entries(Backend).find(([, value]) => value === backend)?.[0];
    return name === undefined ? `backend ${backend}` : `Backend.${name}`;
}
//# sourceMappingURL=model_input.js.map