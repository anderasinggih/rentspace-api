import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import {
  getApiErrorStatus,
  getMysqlErrorMessage,
  requireApiPermission,
} from "@/lib/api-auth";
import {
  BRAND_STORAGE_DIR,
  getBrandCustomStatus,
  resolveBrandFileName,
  type BrandSlot,
} from "@/lib/brand-assets";
import { recordActivity } from "@/services/activity.service";

sharp.concurrency(1);
sharp.cache(false);

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

function parseSlot(raw: unknown): BrandSlot {
  const normalized = String(raw ?? "")
    .trim()
    .toUpperCase();
  if (normalized === "WHITE" || normalized === "BLACK" || normalized === "ICON") {
    return normalized;
  }
  throw new Error("Tipe aset harus WHITE, BLACK, atau ICON.");
}

export async function GET() {
  const { errorResponse } = await requireApiPermission("settings.view");
  if (errorResponse) {
    return errorResponse;
  }
  return NextResponse.json(getBrandCustomStatus());
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("settings.write");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const formData = await request.formData();
    const slot = parseSlot(formData.get("slot"));
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Pilih file gambar logo terlebih dahulu." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_LOGO_BYTES) {
      return NextResponse.json(
        { error: "Ukuran file gambar maksimal 2 MB." },
        { status: 400 }
      );
    }

    const inputBuffer = Buffer.from(await file.arrayBuffer());
    let pngBuffer: Buffer;
    if (slot === "WHITE" || slot === "BLACK") {
      try {
        pngBuffer = await sharp(inputBuffer)
          .ensureAlpha()
          .trim({ threshold: 10 })
          .resize({
            width: 1024,
            height: 1024,
            fit: "inside",
            withoutEnlargement: true,
          })
          .extend({
            top: 12,
            bottom: 12,
            left: 12,
            right: 12,
            background: { r: 0, g: 0, b: 0, alpha: 0 },
          })
          .png()
          .toBuffer();
      } catch {
        pngBuffer = await sharp(inputBuffer)
          .ensureAlpha()
          .resize({
            width: 1024,
            height: 1024,
            fit: "inside",
            withoutEnlargement: true,
          })
          .png()
          .toBuffer();
      }
    } else {
      pngBuffer = await sharp(inputBuffer)
        .ensureAlpha()
        .resize({
          width: 1024,
          height: 1024,
          fit: "inside",
          withoutEnlargement: true,
        })
        .png()
        .toBuffer();
    }

    await fs.mkdir(BRAND_STORAGE_DIR, { recursive: true });
    const targetPath = path.join(BRAND_STORAGE_DIR, resolveBrandFileName(slot));
    await fs.writeFile(targetPath, pngBuffer);

    const slotLabel =
      slot === "WHITE"
        ? "Logo Mode Gelap"
        : slot === "BLACK"
          ? "Logo Mode Terang & PDF"
          : "Ikon Aplikasi & Browser";

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "settings",
      action: "settings.brand_updated",
      entityType: "settings",
      entityId: slot,
      entityLabel: slotLabel,
      entityHref: "/settings/general",
      summary: `Mengunggah ${slotLabel} baru`,
    });

    return NextResponse.json(getBrandCustomStatus());
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(error, "Gagal mengunggah aset logo."),
      },
      { status: getApiErrorStatus(error) }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("settings.write");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const slotParam = request.nextUrl.searchParams.get("slot");
    const slot = parseSlot(slotParam);
    const targetPath = path.join(BRAND_STORAGE_DIR, resolveBrandFileName(slot));

    try {
      await fs.unlink(targetPath);
    } catch {}

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "settings",
      action: "settings.brand_reset",
      entityType: "settings",
      entityId: slot,
      entityLabel: slot,
      entityHref: "/settings/general",
      summary: `Mengembalikan aset ${slot} ke bawaan default`,
    });

    return NextResponse.json(getBrandCustomStatus());
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(error, "Gagal mereset aset logo."),
      },
      { status: getApiErrorStatus(error) }
    );
  }
}
