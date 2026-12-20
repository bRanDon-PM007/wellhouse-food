const byteCount = 2008432640;
const modelName = "gemma-4-e2b-web.litertlm";
const dirName = "wellhouse-food-gemma-v1";
const modelUrl = "https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/" +
  "c6a1202a829ddd234650c1adaebfa7215c935c8b/gemma-4-E2B-it-web.litertlm";

async function directory(create = false) {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(dirName, { create });
}

async function savedModel() {
  try {
    const folder = await directory();
    const handle = await folder.getFileHandle(modelName);
    const file = await handle.getFile();
    return file.size === byteCount ? file : null;
  } catch (error) {
    if (error.name !== "NotFoundError") throw error;
    return null;
  }
}

export function canRunGemma() {
  return Boolean(navigator.gpu && navigator.storage?.getDirectory && navigator.locks);
}

export async function gemmaReady() {
  return Boolean(canRunGemma() && await savedModel());
}

function exclusively(operation) {
  return navigator.locks.request(dirName, { ifAvailable: true }, (lock) => {
    if (!lock) throw new Error("Gemma is already in use in another Wellhouse window.");
    return operation();
  });
}

// Ask the active worker before starting the large download. An older worker may
// serve the updated HTML but cannot yet keep the runtime available offline.
async function ensureOfflineRuntime() {
  const controller = navigator.serviceWorker?.controller;
  if (!controller) throw new Error("Close and reopen Wellhouse online to finish the app update.");
  const confirmed = await new Promise((resolve) => {
    const channel = new MessageChannel();
    const finish = (ready) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(ready);
    };
    const timer = setTimeout(() => finish(false), 1500);
    channel.port1.onmessage = (event) => finish(event.data === "ready");
    controller.postMessage("wellhouse-food-gemma-v1", [channel.port2]);
  });
  if (!confirmed) throw new Error("Close all Wellhouse Food windows and reopen online to finish the app update.");
}

function runWorker(data, signal, status = () => {}) {
  signal.throwIfAborted();
  const worker = new Worker(new URL("./gemma-worker.mjs?v=1", import.meta.url), { type: "module" });
  return new Promise((resolve, reject) => {
    const finish = (error, result) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      worker.terminate();
      if (error) reject(error);
      else resolve(result);
    };
    const abort = () => finish(signal.reason);
    const timer = setTimeout(() => finish(new Error("Gemma took too long on this device. Try again with other apps closed.")), 150000);
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }) => {
      if (data.status) status(data.status);
      else if (data.error) finish(new Error(data.error));
      else finish(null, data.result);
    };
    worker.onerror = () => finish(new Error("Gemma couldn’t start. Reopen Wellhouse online and try again."));
    worker.postMessage(data);
  });
}

export function downloadGemma(signal, update) {
  return exclusively(async () => {
    if (await savedModel()) return;
    if (!navigator.onLine) throw new Error("Connect to Wi-Fi to download Gemma.");
    await ensureOfflineRuntime();
    const { quota, usage } = await navigator.storage.estimate();
    if (quota != null && usage != null && quota - usage < byteCount + 100_000_000) {
      throw new Error("Chrome needs about 2.2 GB of available storage to set up Gemma.");
    }
    if (navigator.storage.persist) await navigator.storage.persist().catch(() => false);
    update("Checking your browser and preparing the offline runtime…");
    await runWorker({ action: "prepare" }, signal);
    signal.throwIfAborted();
    const folder = await directory(true);
    const response = await fetch(modelUrl, { signal, cache: "no-store" });
    if (!response.ok || !response.body) throw new Error("The model download couldn’t start. Check your connection and try again.");
    const size = Number(response.headers.get("Content-Length"));
    if (size && size !== byteCount) throw new Error("The model server returned a different file size. Try again later.");
    const handle = await folder.getFileHandle(modelName, { create: true });
    let bytes = 0;
    let displayed = -1;
    try {
      const output = await handle.createWritable();
      await response.body.pipeThrough(new TransformStream({
        transform(chunk, controller) {
          bytes += chunk.byteLength;
          const percent = Math.min(100, Math.floor(100 * bytes / byteCount));
          if (percent !== displayed) {
            displayed = percent;
            update("Downloading Gemma… " + percent + "%");
          }
          if (bytes > byteCount) throw new Error("The download returned an unexpected file.");
          controller.enqueue(chunk);
        },
        flush() {
          if (bytes !== byteCount) throw new Error("The model download was incomplete. Try again.");
        }
      })).pipeTo(output, { signal });
    } catch (error) {
      await folder.removeEntry(modelName).catch(() => {});
      throw error;
    }
  });
}

export function summarizeWithGemma(facts, signal, update) {
  return exclusively(async () => {
    const file = await savedModel();
    if (!file) throw new Error("Download Gemma first.");
    return runWorker({ action: "summary", file, facts }, signal, update);
  });
}

export function removeGemma() {
  return exclusively(async () => {
    try {
      const folder = await directory();
      await folder.removeEntry(modelName);
    } catch (error) {
      if (error.name !== "NotFoundError") throw error;
    }
  });
}
