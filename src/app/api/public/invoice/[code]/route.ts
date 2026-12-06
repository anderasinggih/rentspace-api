import { NextRequest, NextResponse } from "next/server";
import { getPublicOrderInvoiceByCode } from "@/services/invoice.service";

interface PublicInvoiceRouteContext {
  params: Promise<{ code: string }>;
}

export async function GET(
  request: NextRequest,
  context: PublicInvoiceRouteContext
) {
  try {
    const { code } = await context.params;
    const token = request.nextUrl.searchParams.get("t") ?? "";
    const data = await getPublicOrderInvoiceByCode(code, token);

    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Invoice tidak dapat diakses.";
    const status = message.includes("izin akses") ? 403 : 404;
    return NextResponse.json({ error: message }, { status });
  }
}
