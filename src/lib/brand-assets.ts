import fs from "node:fs";
import path from "node:path";

export type BrandSlot = "WHITE" | "BLACK" | "ICON";

export const BRAND_STORAGE_DIR = path.join(process.cwd(), "storage", "logo");
export const BRAND_DEFAULT_DIR = path.join(process.cwd(), "assets", "brand");

export function resolveBrandFileName(slot: BrandSlot): string {
  if (slot === "BLACK") {
    return "BLACK.png";
  }
  if (slot === "ICON") {
    return "ICON.png";
  }
  return "WHITE.png";
}

function readStorageMtime(fileName: "WHITE.png" | "BLACK.png" | "ICON.png"): number {
  const fullPath = path.join(BRAND_STORAGE_DIR, fileName);
  try {
    return Math.floor(fs.statSync(fullPath).mtimeMs);
  } catch {
    return 0;
  }
}

export function resolveBrandSourcePath(slot: BrandSlot): string | null {
  const fileName = resolveBrandFileName(slot);
  const customPath = path.join(BRAND_STORAGE_DIR, fileName);
  if (fs.existsSync(customPath)) {
    return customPath;
  }

  if (slot === "ICON") {
    return resolveBrandSourcePath("WHITE");
  }

  const defaultPath = path.join(BRAND_DEFAULT_DIR, fileName);
  if (fs.existsSync(defaultPath)) {
    return defaultPath;
  }

  return null;
}

export function getBrandCustomStatus(): {
  hasCustomWhite: boolean;
  hasCustomBlack: boolean;
  hasCustomIcon: boolean;
  version: number;
} {
  const whiteMtime = readStorageMtime("WHITE.png");
  const blackMtime = readStorageMtime("BLACK.png");
  const iconMtime = readStorageMtime("ICON.png");
  const maxMtime = Math.max(whiteMtime, blackMtime, iconMtime);

  return {
    hasCustomWhite: whiteMtime > 0,
    hasCustomBlack: blackMtime > 0,
    hasCustomIcon: iconMtime > 0,
    version: maxMtime || 1,
  };
}
