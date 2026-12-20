const assets = new URL("../vendor/ocr-v1/", import.meta.url);
let library;
let scanning = false;

function loadLibrary() {
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = new URL("tesseract.min.js", assets);
    script.onload = () => {
      if (globalThis.Tesseract) resolve(globalThis.Tesseract);
      else reject(new Error("The text reader couldn’t start."));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("Open Wellhouse while online to download the scanner files."));
    };
    document.head.append(script);
  }).catch((error) => { library = undefined; throw error; });
  return library;
}

async function imageCanvas(file) {
  if (!file.size || file.size > 30 * 1024 * 1024) throw new Error("Choose a photo smaller than 30 MB.");
  const image = await createImageBitmap(file);
  try {
    const factor = Math.min(1, 2400 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * factor));
    canvas.height = Math.max(1, Math.round(image.height * factor));
    const context = canvas.getContext("2d", { alpha: false });
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    image.close();
  }
}

export async function readLabelPhoto(file, status) {
  if (scanning) throw new Error("A label scan is already running.");
  scanning = true;
  let worker;
  let timer;
  let expired = false;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        expired = true;
        reject(new Error("The scan timed out. Try a closer, clearer photo while online."));
      }, 60000);
    });
    const recognize = async () => {
      const canvas = await imageCanvas(file);
      const tesseract = await loadLibrary();
      if (expired) return "";
      worker = await tesseract.createWorker("eng", 1, {
        workerPath: new URL("worker.min.js", assets).href,
        corePath: assets.href,
        langPath: assets.href.replace(/\/$/, ""),
        workerBlobURL: false,
        cacheMethod: "none",
        logger: (message) => {
          if (!expired && message.status === "recognizing text") {
            status("Reading label… " + Math.round(message.progress * 100) + "%");
          }
        },
        errorHandler: () => {}
      });
      if (expired) {
        await worker.terminate();
        return "";
      }
      const result = await worker.recognize(canvas);
      return result.data.text.trim();
    };
    return await Promise.race([recognize(), timeout]);
  } finally {
    clearTimeout(timer);
    if (worker) await worker.terminate().catch(() => {});
    scanning = false;
  }
}
