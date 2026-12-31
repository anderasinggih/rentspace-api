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
  const whitePath = path.join(BRAND_STORAGE_DIR, "WHITE.png");
  const blackPath = path.join(BRAND_STORAGE_DIR, "BLACK.png");
  const iconPath = path.join(BRAND_STORAGE_DIR, "ICON.png");

  const hasCustomWhite = fs.existsSync(whitePath);
  const hasCustomBlack = fs.existsSync(blackPath);
  const hasCustomIcon = fs.existsSync(iconPath);

  let maxMtime = 0;
  for (const p of [whitePath, blackPath, iconPath]) {
    if (fs.existsSync(p)) {
      const mtime = Math.floor(fs.statSync(p).mtimeMs);
      if (mtime > maxMtime) {
        maxMtime = mtime;
      }
    }
  }

  return {
    hasCustomWhite,
    hasCustomBlack,
    hasCustomIcon,
    version: maxMtime || 1,
  };
}
