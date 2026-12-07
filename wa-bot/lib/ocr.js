const path = require("node:path");
const sharp = require("sharp");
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

async function preprocessImageForOcr(buffer) {
  const metadata = await sharp(buffer).metadata();
  const width = metadata.width || 0;
  let scale = 1;
  let pipeline = sharp(buffer).grayscale();

  if (width > 0 && width < 1200) {
    const targetWidth = Math.min(1800, width * 2);
    scale = targetWidth / width;
    pipeline = pipeline.resize({
      width: targetWidth,
      kernel: sharp.kernel.lanczos3,
    });
  }

  const processedBuffer = await pipeline
    .normalize()
    .sharpen()
    .png()
    .toBuffer();

  return { processedBuffer, scale };
}

async function extractTextFromImageBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { text: "", confidence: 0, words: [] };
  }

  const task = ocrQueue
    .catch(() => {})
    .then(async () => {
      const worker = await getWorker();
      const { processedBuffer, scale } = await preprocessImageForOcr(buffer);
      const result = await runWithTimeout(
        worker.recognize(processedBuffer),
        25_000
      );
      const rawWords = Array.isArray(result?.data?.words)
        ? result.data.words
        : [];
      const invScale = scale > 0 ? 1 / scale : 1;
      const words = rawWords
        .filter((item) => item && String(item.text || "").trim().length > 0)
        .slice(0, 200)
        .map((item) => ({
          text: String(item.text || "").trim(),
          confidence: Number(item.confidence || 0),
          bbox: item.bbox
            ? {
                x0: Math.round(Number(item.bbox.x0 || 0) * invScale),
                y0: Math.round(Number(item.bbox.y0 || 0) * invScale),
                x1: Math.round(Number(item.bbox.x1 || 0) * invScale),
                y1: Math.round(Number(item.bbox.y1 || 0) * invScale),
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
