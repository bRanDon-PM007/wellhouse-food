/**
 * Copyright 2026 The ODML Authors.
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
import { SpeculativeDecodingMode } from './wasm_binding_types.js';
// Re-export SpeculativeDecodingMode as it's compatible with the TS API.
export { SpeculativeDecodingMode };
/**
 * Converts a SpeculativeDecodingConfig to the WASM representation.
 */
export function speculativeDecodingConfigToWasm(config) {
    if (config.lenience !== undefined &&
        !(config.lenience >= 0 && config.lenience <= 1)) {
        throw new Error(`lenience must be in [0, 1] or undefined, but got ${config.lenience}.`);
    }
    // Embind requires every field to be present, even if undefined.
    return {
        mode: config.mode === undefined ? undefined : { value: config.mode },
        lenience: config.lenience,
    };
}
/**
 * Converts a WASM SpeculativeDecodingConfig to a SpeculativeDecodingConfig.
 * Unset fields are omitted.
 */
export function wasmSpeculativeDecodingConfigToConfig(config) {
    const result = {};
    if (config.mode !== undefined) {
        result.mode = config.mode.value;
    }
    if (config.lenience !== undefined) {
        result.lenience = config.lenience;
    }
    return result;
}
//# sourceMappingURL=speculative_decoding_config.js.map