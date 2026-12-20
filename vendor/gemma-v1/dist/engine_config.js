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
import { getGlobalLiteRtLm } from './global_litertlm.js';
import { speculativeDecodingConfigToWasm, wasmSpeculativeDecodingConfigToConfig } from './speculative_decoding_config.js';
import { ActivationDataType, Backend, KvCacheType, unwrapWasmResult } from './wasm_binding_types.js';
import { consumeEmscriptenVectorToArray, fillEmscriptenVector } from './wasm_utils.js';
// Re-export these types since they're already compatible with JS.
export { ActivationDataType, KvCacheType };
function overlayDefined(base, overrides) {
    const result = { ...base };
    for (const key of Object.keys(overrides)) {
        const value = overrides[key];
        if (value !== undefined) {
            result[key] = value;
        }
    }
    return result;
}
/**
 * Fills a WasmEngineSettings with the values from an EngineConfig.
 */
export function fillWasmEngineSettingsFromEngineConfig(wasmEngineSettings, engineSettings, backend, wasm = getGlobalLiteRtLm().liteRtLmWasm) {
    // This function only fills an existing WasmEngineSettings object because
    // constructing the WasmEngineSettings object requires loading the model file,
    // and that is best handled in the Engine class.
    if ('mainExecutorSettings' in engineSettings &&
        engineSettings
            .mainExecutorSettings !== undefined) {
        console.warn('EngineConfig.mainExecutorSettings has been removed and is ignored. ' +
            'Pass maxNumTokens, maxNumImages, samplerBackend, backendConfig, and ' +
            'advancedSettings as top-level fields on EngineConfig instead.');
    }
    const wasmExecutorSettings = wasmEngineSettings.getMutableMainExecutorSettings();
    wasmExecutorSettings.setCacheDir(':nocache'); // Not supported in JS.
    if (engineSettings.benchmarkEnabled) {
        wasmEngineSettings.enableBenchmark();
    }
    if (engineSettings.activationDataType !== undefined) {
        wasmExecutorSettings.setActivationDataType({ value: engineSettings.activationDataType });
    }
    if (engineSettings.visionActivationDataType !== undefined) {
        wasmEngineSettings.getMutableVisionExecutorSettings()
            ?.setActivationDataType({ value: engineSettings.visionActivationDataType });
    }
    if (engineSettings.audioActivationDataType !== undefined) {
        wasmEngineSettings.getMutableAudioExecutorSettings()?.setActivationDataType({ value: engineSettings.audioActivationDataType });
    }
    if (engineSettings.maxVisionTokensPerImage !== undefined) {
        wasmEngineSettings.setMaxVisionTokensPerImage(engineSettings.maxVisionTokensPerImage);
    }
    if (engineSettings.minVisionTokensPerImage !== undefined) {
        wasmEngineSettings.setMinVisionTokensPerImage(engineSettings.minVisionTokensPerImage);
    }
    const requestedKvCacheType = engineSettings.kvCacheType ??
        engineSettings.backendConfig
            ?.kv_cache_type;
    if (requestedKvCacheType === KvCacheType.INT8 &&
        backend !== Backend.GPU_ARTISAN) {
        console.warn('INT8 KV cache is not supported for this model; continuing with default KV cache.');
    }
    if (engineSettings.maxNumTokens !== undefined) {
        wasmExecutorSettings.setMaxNumTokens(engineSettings.maxNumTokens);
    }
    if (engineSettings.maxNumImages !== undefined) {
        wasmExecutorSettings.setMaxNumImages(engineSettings.maxNumImages);
    }
    if (engineSettings.samplerBackend !== undefined) {
        wasmExecutorSettings.setSamplerBackend({ value: engineSettings.samplerBackend });
    }
    if (engineSettings.backendConfig !== undefined) {
        // Overlay only caller-defined fields onto the C++ default backend config
        // already initialized on `wasmExecutorSettings`, keeping C++ as the
        // single source of truth for unset fields.
        const backendConfig = engineSettings.backendConfig;
        if (backend === Backend.CPU) {
            const baseCpuConfig = unwrapWasmResult(wasmExecutorSettings.getBackendConfigCpu());
            wasmExecutorSettings.setBackendConfigCpu(overlayDefined(baseCpuConfig, backendConfig));
        }
        else if (backend === Backend.GPU) {
            const baseGpuConfig = unwrapWasmResult(wasmExecutorSettings.getBackendConfigGpu());
            wasmExecutorSettings.setBackendConfigGpu(overlayDefined(baseGpuConfig, backendConfig));
        }
        else if (backend === Backend.GPU_ARTISAN) {
            const partialGpuArtisanConfig = backendConfig;
            if (partialGpuArtisanConfig.num_draft_tokens !== undefined) {
                const n = partialGpuArtisanConfig.num_draft_tokens;
                if (!Number.isInteger(n) || n < 0 || n > 16) {
                    throw new Error(`num_draft_tokens must be an integer in [0, 16], but got ${n}.`);
                }
            }
            const baseGpuArtisanConfig = unwrapWasmResult(wasmExecutorSettings.getBackendConfigGpuArtisan());
            let loraRanksVec = baseGpuArtisanConfig.supported_lora_ranks;
            try {
                if (partialGpuArtisanConfig.supported_lora_ranks !== undefined) {
                    const replacement = new wasm.VectorUint32();
                    const previous = loraRanksVec;
                    loraRanksVec = replacement;
                    previous.delete();
                    fillEmscriptenVector(partialGpuArtisanConfig.supported_lora_ranks, loraRanksVec);
                }
                const { supported_lora_ranks: _, kv_cache_type: _kvCacheType, ...scalarOverrides } = partialGpuArtisanConfig;
                const wasmGpuArtisanConfig = {
                    ...overlayDefined(baseGpuArtisanConfig, scalarOverrides),
                    supported_lora_ranks: loraRanksVec,
                    ...(requestedKvCacheType !== undefined ?
                        { kv_cache_type: { value: requestedKvCacheType } } :
                        {}),
                };
                wasmExecutorSettings.setBackendConfigGpuArtisan(wasmGpuArtisanConfig);
            }
            finally {
                loraRanksVec.delete();
            }
        }
    }
    if (engineSettings.advancedSettings !== undefined) {
        // The advanced settings are unset until the engine is created, so fall
        // back to the C++ defaults.
        const defaultAdv = wasmExecutorSettings.getAdvancedSettings() ??
            wasm.createDefaultAdvancedSettings();
        wasmExecutorSettings.setAdvancedSettings(overlayDefined(defaultAdv, engineSettings.advancedSettings));
    }
    if (backend === Backend.GPU_ARTISAN &&
        engineSettings.kvCacheType !== undefined &&
        engineSettings.backendConfig === undefined) {
        const wasmGpuArtisanConfig = unwrapWasmResult(wasmExecutorSettings.getBackendConfigGpuArtisan());
        wasmGpuArtisanConfig.kv_cache_type = { value: engineSettings.kvCacheType };
        wasmExecutorSettings.setBackendConfigGpuArtisan(wasmGpuArtisanConfig);
        wasmGpuArtisanConfig.supported_lora_ranks.delete();
    }
    if (engineSettings.speculativeDecodingConfig !== undefined) {
        wasmEngineSettings.setSpeculativeDecodingConfig(speculativeDecodingConfigToWasm(engineSettings.speculativeDecodingConfig));
    }
}
/**
 * Converts a WasmEngineSettings to a ResolvedEngineConfig.
 *
 * Fields are populated with the WASM object's values, which may be default
 * values if they were not set. Advanced settings that have not been set yet
 * (i.e. before the engine is created) are filled with the C++ defaults.
 *
 * The returned value omits the `model` field since its TS representation is a
 * URL or stream, which does not match what the WASM object holds.
 */
export function wasmEngineSettingsToEngineConfig(wasmEngineSettings, wasm = getGlobalLiteRtLm().liteRtLmWasm) {
    const wasmExecutorSettings = wasmEngineSettings.getMutableMainExecutorSettings();
    let backendConfig;
    let backend;
    // This isn't ideal, but there's no way to get what backend config is set.
    const cpuConfig = wasmExecutorSettings.getBackendConfigCpu();
    if (!(cpuConfig instanceof Error)) {
        backendConfig = cpuConfig;
        backend = Backend.CPU;
    }
    else {
        const gpuConfig = wasmExecutorSettings.getBackendConfigGpu();
        if (!(gpuConfig instanceof Error)) {
            backendConfig = gpuConfig;
            backend = Backend.GPU;
        }
        else {
            const wasmGpuArtisanConfig = wasmExecutorSettings.getBackendConfigGpuArtisan();
            if (wasmGpuArtisanConfig instanceof Error) {
                throw new Error('Unsupported backend config');
            }
            backendConfig = {
                ...wasmGpuArtisanConfig,
                supported_lora_ranks: consumeEmscriptenVectorToArray(wasmGpuArtisanConfig.supported_lora_ranks),
                kv_cache_type: wasmGpuArtisanConfig.kv_cache_type.value,
            };
            backend = Backend.GPU_ARTISAN;
        }
    }
    const visionSettings = wasmEngineSettings.getMutableVisionExecutorSettings();
    const audioSettings = wasmEngineSettings.getMutableAudioExecutorSettings();
    return {
        backend,
        maxNumTokens: wasmExecutorSettings.getMaxNumTokens(),
        maxNumImages: wasmExecutorSettings.getMaxNumImages(),
        activationDataType: wasmExecutorSettings.getActivationDataType()?.value,
        visionBackend: wasmEngineSettings.getVisionBackend()?.value,
        visionActivationDataType: visionSettings?.getActivationDataType()?.value,
        maxVisionTokensPerImage: wasmEngineSettings.getMaxVisionTokensPerImage(),
        minVisionTokensPerImage: wasmEngineSettings.getMinVisionTokensPerImage(),
        audioBackend: wasmEngineSettings.getAudioBackend()?.value,
        audioActivationDataType: audioSettings?.getActivationDataType()?.value,
        samplerBackend: wasmExecutorSettings.getSamplerBackend().value,
        backendConfig,
        advancedSettings: wasmExecutorSettings.getAdvancedSettings() ??
            wasm.createDefaultAdvancedSettings(),
        benchmarkEnabled: wasmEngineSettings.isBenchmarkEnabled(),
        speculativeDecodingConfig: wasmSpeculativeDecodingConfigToConfig(wasmEngineSettings.getSpeculativeDecodingConfig()),
    };
}
//# sourceMappingURL=engine_config.js.map