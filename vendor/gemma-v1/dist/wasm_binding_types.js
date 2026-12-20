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
import { wrapWasmError } from './errors.js';
import { ReadableStreamDataStreamWrapper } from './readable_stream_data_stream_wrapper.js';
export { ReadableStreamDataStreamWrapper };
/**
 * Backend types for LiteRT-LM.
 */
export const Backend = {
    // Ideally, we'd pull these from the Wasm module, but we want them to be
    // available in JS before the Wasm module is loaded.
    UNSPECIFIED: 0,
    GPU_ARTISAN: 1,
    CPU: 2,
    GPU: 3,
    GOOGLE_TENSOR_ARTISAN: 4,
    NPU: 5,
};
/**
 * Activation data types for LiteRT-LM executors.
 */
export const ActivationDataType = {
    // Ideally, we'd pull these from the Wasm module, but we want them to be
    // available in JS before the Wasm module is loaded.
    FLOAT32: 0,
    FLOAT16: 1,
    INT16: 2,
    INT8: 3,
};
/**
 * Experimental KV cache quantization types for LiteRT-LM executors.
 */
export const KvCacheType = {
    // Ideally, we'd pull these from the Wasm module, but we want them to be
    // available in JS before the Wasm module is loaded.
    DEFAULT: 0,
    INT8: 1,
};
/**
 * How speculative decoding (e.g. MTP) is used during decode.
 */
export const SpeculativeDecodingMode = {
    // Ideally, we'd pull these from the Wasm module, but we want them to be
    // available in JS before the Wasm module is loaded.
    OFF: 0,
    ON: 1,
    ADAPTIVE: 2,
};
/**
 * Returns the value of a `WasmResult`, or throws its error (wrapped as a
 * `LiteRtLmError` when it carries a `StatusCode`).
 */
export function unwrapWasmResult(result) {
    if (result instanceof Error) {
        throw wrapWasmError(result);
    }
    return result;
}
/**
 * LiteRT-LM SamplerType enum values
 */
export const SamplerType = {
    TYPE_UNSPECIFIED: 0,
    TOP_K: 1,
    TOP_P: 2,
    GREEDY: 3,
};
/**
 * Input overflow strategies for embedding computations.
 */
export const InputOverflowStrategy = {
    CHUNK_AND_AVERAGE: 0,
    TRUNCATE: 1,
    ERROR: 2,
};
//# sourceMappingURL=wasm_binding_types.js.map