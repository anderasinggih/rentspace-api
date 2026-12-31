import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import sharp from "sharp";
import {
  BRAND_STORAGE_DIR,
  resolveBrandSourcePath,
} from "@/lib/brand-assets";

interface BrandRouteContext {
  params: Promise<{ filename: string }>;
}

type BrandAssetKey =
  | "WHITE.png"
  | "BLACK.png"
  | "ICON.png"
  | "icon-192.png"
  | "icon-512.png"
  | "apple-touch-icon.png";

const ALLOWED_ASSETS = new Set<string>([
  "WHITE.png",
  "BLACK.png",
  "ICON.png",
  "icon-192.png",
  "icon-512.png",
  "apple-touch-icon.png",
]);

const renderedCache = new Map<string, { cacheKey: string; buffer: Buffer }>();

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

  const stat = await fs.stat(sourcePath);
  const cacheKey = `${sourcePath}:${stat.mtimeMs}`;
  const cached = renderedCache.get(asset);
  if (cached && cached.cacheKey === cacheKey) {
    return cached.buffer;
  }

  const isCustomSquareIcon =
    sourcePath === path.join(BRAND_STORAGE_DIR, "ICON.png");

  let buffer: Buffer;
  if (asset === "WHITE.png" || asset === "BLACK.png") {
    buffer = await renderTrimmedLogo(sourcePath);
  } else if (asset === "ICON.png") {
    buffer = await renderSquareAppIcon(sourcePath, 256, isCustomSquareIcon);
  } else if (asset === "icon-192.png") {
    buffer = await renderSquareAppIcon(sourcePath, 192, isCustomSquareIcon);
  } else if (asset === "icon-512.png") {
    buffer = await renderSquareAppIcon(sourcePath, 512, isCustomSquareIcon);
  } else {
    buffer = await renderSquareAppIcon(sourcePath, 180, isCustomSquareIcon);
  }

  renderedCache.set(asset, { cacheKey, buffer });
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
        "Cache-Control": "public, max-age=60, must-revalidate",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "File logo tidak ditemukan." },
      { status: 404 }
    );
  }
}
