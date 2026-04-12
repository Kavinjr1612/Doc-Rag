import { pipeline, env } from "@huggingface/transformers";

// Disable local models, use caching
env.allowLocalModels = false;
env.useBrowserCache = true;

let extractor: any = null;

// Listen for messages from the main thread
self.addEventListener("message", async (event) => {
  const { id, text } = event.data;

  try {
    if (!extractor) {
      self.postMessage({ id: "status", status: "loading" });
      extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
        dtype: "q8",
      });
      self.postMessage({ id: "status", status: "ready" });
    }

    // Process the text
    const output = await extractor(text, { pooling: "mean", normalize: true });
    
    // Send back the result (Array.from converts Float32Array to standard array)
    self.postMessage({
      id,
      status: "success",
      embedding: Array.from(output.data),
    });
  } catch (err: any) {
    self.postMessage({
      id,
      status: "error",
      error: err.message,
    });
  }
});
