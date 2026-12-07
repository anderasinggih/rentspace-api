import { NextRequest, NextResponse } from "next/server";
import { readPublicOrderAgreementPdf } from "@/services/agreement.service";

interface PublicAgreementPdfContext {
  params: Promise<{ code: string }>;
}

export async function GET(
  request: NextRequest,
  context: PublicAgreementPdfContext
) {
  try {
    const { code } = await context.params;
    const token = request.nextUrl.searchParams.get("t") ?? "";
    const { buffer, downloadFileName } = await readPublicOrderAgreementPdf(
      code,
      token
    );

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${downloadFileName}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal mengunduh surat perjanjian PDF.",
      },
      { status: 404 }
    );
  }
}
