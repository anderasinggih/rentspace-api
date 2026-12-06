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
    return { text: "", confidence: 0 };
  }

  const task = ocrQueue
    .catch(() => {})
    .then(async () => {
      const worker = await getWorker();
      const result = await runWithTimeout(worker.recognize(buffer), 25_000);
      return {
        text: String(result?.data?.text || "").trim(),
        confidence: Number(result?.data?.confidence || 0),
      };
    });

  ocrQueue = task.catch(() => {});
  return task;
}

module.exports = {
  extractTextFromImageBuffer,
};
