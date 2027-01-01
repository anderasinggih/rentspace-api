import { NextResponse } from "next/server";
import {
  ALLOWED_BRAND_ASSETS,
  renderBrandAssetBuffer,
  type BrandAssetKey,
} from "@/lib/brand-render";

interface BrandRouteContext {
  params: Promise<{ filename: string }>;
}

export async function GET(_request: Request, context: BrandRouteContext) {
  const { filename } = await context.params;
  if (!ALLOWED_BRAND_ASSETS.has(filename)) {
    return NextResponse.json(
      { error: "Aset logo tidak ditemukan." },
      { status: 404 }
    );
  }

  try {
    const buffer = await renderBrandAssetBuffer(filename as BrandAssetKey);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Length": String(buffer.length),
        "Cache-Control": "public, max-age=60, must-revalidate",
      },
    });
  } catch (error) {
    console.error(`[brand] gagal memuat ${filename}:`, error);
    return NextResponse.json(
      { error: "File logo tidak ditemukan." },
      { status: 404 }
    );
  }
}
