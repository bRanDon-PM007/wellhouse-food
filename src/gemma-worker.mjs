import { Engine } from "../vendor/gemma-v1/dist/engine.js";
import { loadLiteRtLm } from "../vendor/gemma-v1/dist/load_litertlm.js";

async function prepare() {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) throw new Error("Chrome couldn’t access WebGPU on this device. The regular recap is available.");
  await loadLiteRtLm(new URL("../vendor/gemma-v1/wasm/", import.meta.url).href);
}

async function summarize(file, facts) {
  self.postMessage({ status: "Loading Gemma on this device…" });
  await prepare();
  const engine = await Engine.create({ model: file, maxNumTokens: 1024 });
  try {
    const conversation = await engine.createConversation({
      preface: {
        messages: [{
          role: "system",
          content: "Write a short, neutral food diary recap using only the supplied facts. " +
            "Give one observation about the meal log and one practical next step about logging, in two short sentences. " +
            "Use no numbers or headings. Do not infer unlogged food, give medical advice, " +
            "judge the diet, or suggest changing what the person eats."
        }],
        extra_context: { enable_thinking: false }
      },
      sessionConfig: { maxOutputTokens: 120 }
    });
    try {
      self.postMessage({ status: "Writing the recap on this device…" });
      const response = await conversation.sendMessage(JSON.stringify(facts));
      const items = response.content ?? [];
      const summary = (typeof items === "string" ? items : items
        .filter((item) => item.type === "text").map((item) => item.text).join(" ")).trim();
      if (!summary || summary.length > 620 || /\d|<\/?(?:think|analysis)>/i.test(summary)) {
        throw new Error("Gemma didn’t return a usable recap. Your recorded totals are shown above.");
      }
      return summary;
    } finally {
      await conversation.close();
    }
  } finally {
    await engine.delete();
  }
}

self.onmessage = async ({ data }) => {
  try {
    if (data.action === "prepare") {
      await prepare();
      self.postMessage({ result: true });
    } else {
      self.postMessage({ result: await summarize(data.file, data.facts) });
    }
  } catch (error) {
    console.error(error);
    self.postMessage({ error: error.message || "Gemma couldn’t complete this request." });
  }
};
