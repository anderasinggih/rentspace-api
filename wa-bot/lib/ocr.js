const path = require("node:path");
const { createWorker } = require("tesseract.js");

let workerPromise = null;
let ocrQueue = Promise.resolve();

async function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker(["ind", "eng"], 1, {
      cachePath: path.join(__dirname, ".."),
      logger: () => {},
    }).catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

function runWithTimeout(promise, timeoutMs) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("Proses OCR melewati batas waktu."));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

async function extractTextFromImageBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { text: "", confidence: 0, words: [] };
  }

  const task = ocrQueue
    .catch(() => {})
    .then(async () => {
      const worker = await getWorker();
      const result = await runWithTimeout(worker.recognize(buffer), 25_000);
      const rawWords = Array.isArray(result?.data?.words)
        ? result.data.words
        : [];
      const words = rawWords
        .filter((item) => item && String(item.text || "").trim().length > 0)
        .slice(0, 200)
        .map((item) => ({
          text: String(item.text || "").trim(),
          confidence: Number(item.confidence || 0),
          bbox: item.bbox
            ? {
                x0: Number(item.bbox.x0 || 0),
                y0: Number(item.bbox.y0 || 0),
                x1: Number(item.bbox.x1 || 0),
                y1: Number(item.bbox.y1 || 0),
              }
            : null,
        }));
      return {
        text: String(result?.data?.text || "").trim(),
        confidence: Number(result?.data?.confidence || 0),
        words,
      };
    });

  ocrQueue = task.catch(() => {});
  return task;
}

module.exports = {
  extractTextFromImageBuffer,
};
