// Runs one optimizer search off the main thread.

import { optimize } from "../engine/optimizer.js";

self.onmessage = (event) => {
  const { type, input } = event.data ?? {};
  if (type !== "optimize") return;
  try {
    const result = optimize(input, (progress) => self.postMessage({ type: "progress", progress }));
    self.postMessage({ type: "done", result });
  } catch (error) {
    self.postMessage({ type: "error", message: String(error?.message ?? error) });
  }
};
