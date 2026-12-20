// src/gpu_adapter_info.ts
var HANDHELD_APPLE_GPU_HINT = "Apple A15";
var APPLE_GPU_PATTERN = /\bapple (?:(a)(\d{1,2}[xz]?)|(m)(\d{1,2}))(?: (pro|max|ultra))?\b/i;
function parseAppleGpuName(text) {
  const match = APPLE_GPU_PATTERN.exec(text);
  if (!match) return void 0;
  const series = (match[1] ?? match[3]).toUpperCase();
  const generation = (match[2] ?? match[4]).toUpperCase();
  const tier = match[5];
  const tierName = tier ? ` ${tier[0].toUpperCase()}${tier.slice(1).toLowerCase()}` : "";
  return `Apple ${series}${generation}${tierName}`;
}
function classifyFormFactor(userAgent, maxTouchPoints) {
  if (/iPhone|iPod/i.test(userAgent)) return "phone";
  if (/iPad/i.test(userAgent)) return "tablet";
  if (/Macintosh|Mac OS X/i.test(userAgent)) {
    return maxTouchPoints > 0 ? "tablet" : "desktop";
  }
  return "unknown";
}
function readWebGlRenderer(gl) {
  const renderer = gl.getParameter(gl.RENDERER);
  if (typeof renderer === "string" && renderer !== "" && renderer.toLowerCase() !== "webkit webgl") {
    return renderer;
  }
  const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
  if (!debugInfo) return "";
  const unmasked = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
  return typeof unmasked === "string" ? unmasked : "";
}
var WEBGL_CONTEXT_ATTRIBUTES = {
  alpha: false,
  depth: false,
  stencil: false,
  antialias: false,
  failIfMajorPerformanceCaveat: true
};
function getWebGlContext(canvas) {
  return canvas.getContext("webgl2", WEBGL_CONTEXT_ATTRIBUTES) ?? canvas.getContext("webgl", WEBGL_CONTEXT_ATTRIBUTES);
}
var cachedWebGlRenderer;
function resetWebGlRendererCacheForTesting() {
  cachedWebGlRenderer = void 0;
}
function probeWebGlRenderer() {
  if (cachedWebGlRenderer !== void 0) return cachedWebGlRenderer;
  let renderer = "";
  let gl = null;
  if (typeof OffscreenCanvas !== "undefined") {
    try {
      gl = getWebGlContext(new OffscreenCanvas(1, 1));
    } catch {
      gl = null;
    }
  }
  if (!gl && typeof document !== "undefined") {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      gl = getWebGlContext(canvas);
    } catch {
      gl = null;
    }
  }
  if (gl) {
    try {
      renderer = readWebGlRenderer(gl);
    } catch {
      renderer = "";
    } finally {
      try {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      } catch {
      }
    }
  }
  cachedWebGlRenderer = renderer;
  return renderer;
}
function overrideAdapterInfoName(device, gpuName) {
  const info = device.adapterInfo;
  const wrappedInfo = new Proxy(info, {
    get(target, property) {
      if (property === "device" || property === "description") {
        return gpuName;
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    }
  });
  Object.defineProperty(device, "adapterInfo", {
    value: wrappedInfo,
    configurable: true,
    enumerable: true
  });
}
var CHROMIUM_APPLE_ARCH_PATTERN = /^(?:metal|common)-\d+$/i;
function getBrowserPlatform() {
  const nav = typeof navigator === "undefined" ? void 0 : navigator;
  return {
    probeWebGlRenderer,
    userAgent: nav?.userAgent ?? "",
    maxTouchPoints: nav?.maxTouchPoints ?? 0
  };
}
function fixDeviceInfoWithWebGl(device, options = {}, platform = getBrowserPlatform()) {
  const info = device.adapterInfo;
  if (!info || typeof info.vendor !== "string" || info.vendor.toLowerCase() !== "apple") {
    return;
  }
  const deviceName = typeof info.device === "string" ? info.device : "";
  const description = typeof info.description === "string" ? info.description : "";
  if (parseAppleGpuName(`${deviceName} ${description}`)) return;
  let gpuName;
  const isChromiumAdapter = typeof info.architecture === "string" && CHROMIUM_APPLE_ARCH_PATTERN.test(info.architecture);
  if (isChromiumAdapter && (options.identifyGpuWithWebGl ?? true)) {
    gpuName = parseAppleGpuName(platform.probeWebGlRenderer());
  }
  if (!gpuName && !isChromiumAdapter) {
    const formFactor = classifyFormFactor(platform.userAgent, platform.maxTouchPoints);
    if (formFactor === "phone" || formFactor === "tablet") {
      gpuName = HANDHELD_APPLE_GPU_HINT;
    }
  }
  if (gpuName) {
    overrideAdapterInfoName(device, gpuName);
  }
}

// src/run_script_helper.ts
async function fetchAndRunScript(scriptUrl) {
  const response = await fetch(scriptUrl);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch ${scriptUrl}: ${response.status} ${response.statusText}`
    );
  }
  const source = await response.text();
  (0, eval)(`${source}
//# sourceURL=${scriptUrl}`);
}
async function runScript(scriptUrl) {
  if (typeof importScripts === "function") {
    try {
      importScripts(scriptUrl.toString());
    } catch (e) {
      if (!(e instanceof TypeError)) {
        throw e;
      }
      await fetchAndRunScript(scriptUrl.toString());
    }
  } else {
    const script = document.createElement("script");
    script.src = scriptUrl.toString();
    script.crossOrigin = "anonymous";
    return new Promise((resolve, revoke) => {
      script.addEventListener("load", () => {
        resolve();
      }, false);
      script.addEventListener("error", (e) => {
        revoke(e);
      }, false);
      document.body.appendChild(script);
    });
  }
}

// src/wasm_loader.ts
var createWasmLib = async (constructorFcn, wasmLoaderScript, assetLoaderScript, glCanvas, fileLocator) => {
  if (wasmLoaderScript) {
    await runScript(wasmLoaderScript);
  }
  if (!self.ModuleFactory) {
    throw new Error("ModuleFactory not set.");
  }
  if (assetLoaderScript) {
    await runScript(assetLoaderScript);
    if (!self.ModuleFactory) {
      throw new Error("ModuleFactory not set.");
    }
  }
  if (self.Module && fileLocator) {
    const moduleFileLocator = self.Module;
    moduleFileLocator.locateFile = fileLocator.locateFile;
    if (fileLocator.mainScriptUrlOrBlob) {
      moduleFileLocator.mainScriptUrlOrBlob = fileLocator.mainScriptUrlOrBlob;
    }
  }
  const module = await self.ModuleFactory(self.Module || fileLocator);
  self.ModuleFactory = self.Module = void 0;
  return new constructorFcn(module, glCanvas);
};

// src/webgpu_device.ts
var DESIRED_WEBGPU_FEATURES = [
  "shader-f16",
  "subgroups"
];
async function createDefaultWebGpuDevice(options = {}) {
  const adapterDescriptor = {
    powerPreference: "high-performance"
  };
  const adapter = await navigator.gpu.requestAdapter(adapterDescriptor);
  if (!adapter) {
    throw new Error("No GPU adapter found.");
  }
  const requiredLimits = {
    maxBufferSize: adapter.limits.maxBufferSize,
    maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
    maxStorageBuffersPerShaderStage: adapter.limits.maxStorageBuffersPerShaderStage,
    maxTextureDimension2D: adapter.limits.maxTextureDimension2D
  };
  const requiredFeatures = [];
  for (const feature of DESIRED_WEBGPU_FEATURES) {
    if (adapter.features.has(feature)) {
      requiredFeatures.push(feature);
    }
  }
  const device = await adapter.requestDevice({
    requiredFeatures,
    requiredLimits
  });
  try {
    fixDeviceInfoWithWebGl(device, options);
  } catch (error) {
    console.warn(
      "Failed to refine WebGPU adapterInfo; using browser default:",
      error
    );
  }
  return device;
}
export {
  HANDHELD_APPLE_GPU_HINT,
  classifyFormFactor,
  createDefaultWebGpuDevice,
  createWasmLib,
  fixDeviceInfoWithWebGl,
  overrideAdapterInfoName,
  parseAppleGpuName,
  probeWebGlRenderer,
  readWebGlRenderer,
  resetWebGlRendererCacheForTesting
};
//# sourceMappingURL=index.js.map