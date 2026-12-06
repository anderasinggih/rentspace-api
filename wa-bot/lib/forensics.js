const sharp = require("sharp");

const EDITOR_SIGNATURES = [
  { pattern: /adobe\s*photoshop/i, label: "Adobe Photoshop" },
  { pattern: /\bcanva\b/i, label: "Canva" },
  { pattern: /\bpicsart\b/i, label: "PicsArt" },
  { pattern: /\bsnapseed\b/i, label: "Snapseed" },
  { pattern: /\bpixellab\b/i, label: "PixelLab" },
  { pattern: /\bgimp\b/i, label: "GIMP" },
  { pattern: /\bfigma\b/i, label: "Figma" },
  { pattern: /\bphotopea\b/i, label: "Photopea" },
  { pattern: /\bcapcut\b/i, label: "CapCut" },
  { pattern: /\binshot\b/i, label: "InShot" },
  { pattern: /fake\s*transfer|struk\s*palsu/i, label: "Generator Struk Palsu" },
];

async function computeDHash(buffer) {
  const { data } = await sharp(buffer)
    .grayscale()
    .resize(9, 8, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });

  let bits = "";
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const left = data[row * 9 + col];
      const right = data[row * 9 + col + 1];
      bits += left > right ? "1" : "0";
    }
  }

  let hex = "";
  for (let i = 0; i < 64; i += 4) {
    hex += Number.parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
}

function detectEditorTags(buffer, metadata) {
  const chunks = [];
  if (metadata.exif) {
    chunks.push(metadata.exif.toString("latin1"));
  }
  if (metadata.xmp) {
    chunks.push(metadata.xmp.toString("utf8"));
  }
  if (metadata.icc) {
    chunks.push(metadata.icc.toString("latin1"));
  }
  if (Array.isArray(metadata.comments)) {
    for (const c of metadata.comments) {
      if (c && c.text) {
        chunks.push(String(c.text));
      }
    }
  }

  const headSlice = buffer.subarray(0, Math.min(buffer.length, 65_536));
  chunks.push(headSlice.toString("latin1"));
  const combined = chunks.join(" ");

  const found = [];
  for (const sig of EDITOR_SIGNATURES) {
    if (sig.pattern.test(combined)) {
      found.push(sig.label);
    }
  }
  return Array.from(new Set(found));
}

function sampleRingStats(rgb, width, height, channels, x0, y0, x1, y1, margin) {
  const minX = Math.max(0, Math.floor(x0 - margin));
  const maxX = Math.min(width - 1, Math.ceil(x1 + margin));
  const minY = Math.max(0, Math.floor(y0 - margin));
  const maxY = Math.min(height - 1, Math.ceil(y1 + margin));

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;
  const points = [];

  for (let x = minX; x <= maxX; x += 2) {
    points.push([x, minY], [x, maxY]);
  }
  for (let y = minY; y <= maxY; y += 2) {
    points.push([minX, y], [maxX, y]);
  }

  for (const [px, py] of points) {
    const offset = (py * width + px) * channels;
    sumR += rgb[offset];
    sumG += rgb[offset + 1];
    sumB += rgb[offset + 2];
    count += 1;
  }

  if (count === 0) {
    return null;
  }

  const meanR = sumR / count;
  const meanG = sumG / count;
  const meanB = sumB / count;

  let varSum = 0;
  for (const [px, py] of points) {
    const offset = (py * width + px) * channels;
    const dr = rgb[offset] - meanR;
    const dg = rgb[offset + 1] - meanG;
    const db = rgb[offset + 2] - meanB;
    varSum += Math.sqrt(dr * dr + dg * dg + db * db);
  }

  return {
    r: meanR,
    g: meanG,
    b: meanB,
    spread: varSum / count,
  };
}

async function analyzeNominalPatch(buffer, nominalWords) {
  if (!Array.isArray(nominalWords) || nominalWords.length === 0) {
    return { backgroundPatchAnomaly: false, maxPatchDelta: 0 };
  }

  const { data, info } = await sharp(buffer)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let maxDelta = 0;
  let anomaly = false;

  for (const word of nominalWords) {
    const b = word.bbox;
    if (!b || b.x1 <= b.x0 || b.y1 <= b.y0) {
      continue;
    }

    const inner = sampleRingStats(
      data,
      info.width,
      info.height,
      info.channels,
      b.x0,
      b.y0,
      b.x1,
      b.y1,
      4
    );
    const outer = sampleRingStats(
      data,
      info.width,
      info.height,
      info.channels,
      b.x0,
      b.y0,
      b.x1,
      b.y1,
      20
    );

    if (!inner || !outer) {
      continue;
    }

    const delta = Math.sqrt(
      (inner.r - outer.r) ** 2 +
        (inner.g - outer.g) ** 2 +
        (inner.b - outer.b) ** 2
    );

    if (inner.spread < 18 && outer.spread < 18) {
      if (delta > maxDelta) {
        maxDelta = delta;
      }
      if (delta >= 26) {
        anomaly = true;
      }
    }
  }

  return {
    backgroundPatchAnomaly: anomaly,
    maxPatchDelta: Math.round(maxDelta),
  };
}

async function analyzeImageForensics(buffer, ocrWords) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return null;
  }

  const metadata = await sharp(buffer).metadata();
  const dHash = await computeDHash(buffer);
  const detectedEditorTags = detectEditorTags(buffer, metadata);

  const safeWords = Array.isArray(ocrWords) ? ocrWords : [];
  const nominalWords = safeWords.filter((w) =>
    /^(?:rp\.?|idr)?[0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{2})?$/i.test(
      String(w.text || "").trim()
    )
  );

  const avgWordConfidence =
    safeWords.length > 0
      ? Math.round(
          safeWords.reduce((sum, w) => sum + Number(w.confidence || 0), 0) /
            safeWords.length
        )
      : null;

  const nominalWordConfidence =
    nominalWords.length > 0
      ? Math.round(
          nominalWords.reduce((sum, w) => sum + Number(w.confidence || 0), 0) /
            nominalWords.length
        )
      : null;

  const patch = await analyzeNominalPatch(buffer, nominalWords);

  return {
    dHash,
    width: metadata.width || 0,
    height: metadata.height || 0,
    format: metadata.format || null,
    fileSize: buffer.length,
    detectedEditorTags,
    backgroundPatchAnomaly: patch.backgroundPatchAnomaly,
    maxPatchDelta: patch.maxPatchDelta,
    avgWordConfidence,
    nominalWordConfidence,
  };
}

module.exports = {
  analyzeImageForensics,
  computeDHash,
};
