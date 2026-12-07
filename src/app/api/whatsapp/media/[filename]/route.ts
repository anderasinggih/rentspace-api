import { NextRequest, NextResponse } from "next/server";
import { requireApiAnyPermission } from "@/lib/api-auth";
import { readChatMediaFile } from "@/lib/media-storage";

interface MediaRouteContext {
  params: Promise<{ filename: string }>;
}

export async function GET(request: NextRequest, context: MediaRouteContext) {
  const { errorResponse } = await requireApiAnyPermission([
    "chat.view",
    "orders.view",
    "customers.view",
  ]);
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { filename } = await context.params;
    const { buffer, mimeType, fileName } = await readChatMediaFile(filename);
    const totalLength = buffer.length;
    const rangeHeader = request.headers.get("range");

    if (rangeHeader) {
      const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
      if (match) {
        const start = match[1] ? Number.parseInt(match[1], 10) : 0;
        const end = match[2]
          ? Math.min(Number.parseInt(match[2], 10), totalLength - 1)
          : totalLength - 1;

        if (
          Number.isInteger(start) &&
          Number.isInteger(end) &&
          start >= 0 &&
          start <= end &&
          end < totalLength
        ) {
          const chunk = buffer.subarray(start, end + 1);
          return new NextResponse(new Uint8Array(chunk), {
            status: 206,
            headers: {
              "Content-Type": mimeType,
              "Content-Length": String(chunk.length),
              "Content-Range": `bytes ${start}-${end}/${totalLength}`,
              "Accept-Ranges": "bytes",
              "Cache-Control": "private, max-age=31536000, immutable",
            },
          });
        }
      }
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Length": String(totalLength),
        "Accept-Ranges": "bytes",
        "Content-Disposition": `inline; filename="${fileName}"`,
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "File media tidak ditemukan." },
      { status: 404 }
    );
  }
}
