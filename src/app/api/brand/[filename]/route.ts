import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import sharp from "sharp";

interface BrandRouteContext {
  params: Promise<{ filename: string }>;
}

const BRAND_STORAGE_DIR = path.join(process.cwd(), "storage", "logo");

type BrandAssetKey =
  | "WHITE.png"
  | "BLACK.png"
  | "icon-192.png"
  | "icon-512.png"
  | "apple-touch-icon.png";

const ALLOWED_ASSETS = new Set<string>([
  "WHITE.png",
  "BLACK.png",
  "icon-192.png",
  "icon-512.png",
  "apple-touch-icon.png",
]);

const renderedCache = new Map<string, { mtimeMs: number; buffer: Buffer }>();

async function renderTrimmedLogo(sourcePath: string): Promise<Buffer> {
  return sharp(sourcePath)
    .ensureAlpha()
    .trim({ threshold: 10 })
    .extend({
      top: 12,
      bottom: 12,
      left: 12,
      right: 12,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
}

async function renderSquareAppIcon(
  sourcePath: string,
  size: number
): Promise<Buffer> {
  const paddingX = Math.round(size * 0.11);
  const maxWidth = size - paddingX * 2;
  const maxHeight = Math.round(size * 0.56);

  const wordmark = await sharp(sourcePath)
    .ensureAlpha()
    .trim({ threshold: 10 })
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

async function resolveBrandAsset(asset: BrandAssetKey): Promise<Buffer> {
  const sourceFile = asset === "BLACK.png" ? "BLACK.png" : "WHITE.png";
  const sourcePath = path.join(BRAND_STORAGE_DIR, sourceFile);
  const stat = await fs.stat(sourcePath);

  const cached = renderedCache.get(asset);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return cached.buffer;
  }

  let buffer: Buffer;
  if (asset === "WHITE.png" || asset === "BLACK.png") {
    buffer = await renderTrimmedLogo(sourcePath);
  } else if (asset === "icon-192.png") {
    buffer = await renderSquareAppIcon(sourcePath, 192);
  } else if (asset === "icon-512.png") {
    buffer = await renderSquareAppIcon(sourcePath, 512);
  } else {
    buffer = await renderSquareAppIcon(sourcePath, 180);
  }

  renderedCache.set(asset, { mtimeMs: stat.mtimeMs, buffer });
  return buffer;
}

export async function GET(_request: Request, context: BrandRouteContext) {
  const { filename } = await context.params;
  if (!ALLOWED_ASSETS.has(filename)) {
    return NextResponse.json(
      { error: "Aset logo tidak ditemukan." },
      { status: 404 }
    );
  }

  try {
    const buffer = await resolveBrandAsset(filename as BrandAssetKey);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Length": String(buffer.length),
        "Cache-Control": "public, max-age=86400, must-revalidate",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "File logo di storage/logo tidak ditemukan." },
      { status: 404 }
    );
  }
}
