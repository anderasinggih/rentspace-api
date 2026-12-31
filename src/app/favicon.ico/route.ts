import { NextResponse } from "next/server";
import { renderBrandAssetBuffer } from "@/lib/brand-render";

export async function GET() {
  try {
    const buffer = await renderBrandAssetBuffer("icon-192.png");
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Length": String(buffer.length),
        "Cache-Control": "public, max-age=60, must-revalidate",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
