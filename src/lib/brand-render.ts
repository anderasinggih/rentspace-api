import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  BRAND_DEFAULT_DIR,
  BRAND_STORAGE_DIR,
  resolveBrandSourcePath,
} from "@/lib/brand-assets";

sharp.concurrency(1);
sharp.cache(false);

export type BrandAssetKey =
  | "WHITE.png"
  | "BLACK.png"
  | "ICON.png"
  | "icon-192.png"
  | "icon-512.png"
  | "apple-touch-icon.png";

export const ALLOWED_BRAND_ASSETS = new Set<string>([
  "WHITE.png",
  "BLACK.png",
  "ICON.png",
  "icon-192.png",
  "icon-512.png",
  "apple-touch-icon.png",
]);

const renderedCache = new Map<string, { cacheKey: string; buffer: Buffer }>();
const inflightRender = new Map<string, Promise<Buffer>>();

async function renderSquareAppIcon(
  sourcePath: string,
  size: number,
  isCustomSquareIcon: boolean
): Promise<Buffer> {
  if (isCustomSquareIcon) {
    return sharp(sourcePath)
      .ensureAlpha()
      .resize({
        width: size,
        height: size,
        fit: "contain",
        background: { r: 9, g: 9, b: 11, alpha: 1 },
      })
      .png()
      .toBuffer();
  }

  const paddingX = Math.round(size * 0.11);
  const maxWidth = size - paddingX * 2;
  const maxHeight = Math.round(size * 0.56);

  const wordmark = await sharp(sourcePath)
    .ensureAlpha()
    .resize({
      width: maxWidth,
      height: maxHeight,
      fit: "inside",
      withoutEnlargement: false,
    })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 9, g: 9, b: 11, alpha: 1 },
    },
  })
    .composite([{ input: wordmark, gravity: "center" }])
    .png()
    .toBuffer();
}

export async function renderBrandAssetBuffer(
  asset: BrandAssetKey
): Promise<Buffer> {
  const slot =
    asset === "BLACK.png"
      ? "BLACK"
      : asset === "WHITE.png"
        ? "WHITE"
        : "ICON";
  const sourcePath = resolveBrandSourcePath(slot);
  if (!sourcePath) {
    throw new Error("Aset logo tidak ditemukan.");
  }

  const isDefaultAsset = sourcePath.startsWith(BRAND_DEFAULT_DIR);
  const directFilePath = isDefaultAsset
    ? path.join(BRAND_DEFAULT_DIR, asset)
    : asset === "WHITE.png" || asset === "BLACK.png"
      ? sourcePath
      : null;

  const statTarget = directFilePath ?? sourcePath;
  const stat = await fs.stat(statTarget);
  const cacheKey = `${statTarget}:${stat.mtimeMs}`;
  const cached = renderedCache.get(asset);
  if (cached && cached.cacheKey === cacheKey) {
    return cached.buffer;
  }

  const existingPromise = inflightRender.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    let buffer: Buffer;
    if (directFilePath) {
      buffer = await fs.readFile(directFilePath);
    } else {
      const isCustomSquareIcon =
        sourcePath === path.join(BRAND_STORAGE_DIR, "ICON.png");
      const size =
        asset === "ICON.png"
          ? 256
          : asset === "icon-192.png"
            ? 192
            : asset === "icon-512.png"
              ? 512
              : 180;
      buffer = await renderSquareAppIcon(sourcePath, size, isCustomSquareIcon);
    }

    renderedCache.set(asset, { cacheKey, buffer });
    return buffer;
  })().finally(() => {
    inflightRender.delete(cacheKey);
  });

  inflightRender.set(cacheKey, task);
  return task;
}
