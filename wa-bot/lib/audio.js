const { execFile } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const ffmpegPath = require("ffmpeg-static");

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    execFile(ffmpegPath, args, { timeout: 25_000 }, (error, _stdout, stderr) => {
      if (error) {
        reject(new Error(stderr || error.message));
        return;
      }
      resolve();
    });
  });
}

async function transcodeToWhatsappOpus(inputBuffer) {
  if (!ffmpegPath) {
    throw new Error("Binary ffmpeg-static tidak tersedia.");
  }

  const id = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
  const inFile = path.join(os.tmpdir(), `rp-vn-in-${id}`);
  const outFile = path.join(os.tmpdir(), `rp-vn-out-${id}.ogg`);

  try {
    await fs.writeFile(inFile, inputBuffer);
    await runFfmpeg([
      "-y",
      "-i",
      inFile,
      "-vn",
      "-c:a",
      "libopus",
      "-b:a",
      "32k",
      "-ar",
      "48000",
      "-ac",
      "1",
      "-application",
      "voip",
      outFile,
    ]);
    return await fs.readFile(outFile);
  } finally {
    await fs.rm(inFile, { force: true }).catch(() => {});
    await fs.rm(outFile, { force: true }).catch(() => {});
  }
}

module.exports = {
  transcodeToWhatsappOpus,
};
