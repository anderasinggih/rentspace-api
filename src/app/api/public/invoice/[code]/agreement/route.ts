import { NextRequest, NextResponse } from "next/server";
import { signOrderAgreementPublic } from "@/services/agreement.service";

interface PublicAgreementContext {
  params: Promise<{ code: string }>;
}

export async function POST(
  request: NextRequest,
  context: PublicAgreementContext
) {
  try {
    const { code } = await context.params;
    const body = (await request.json()) as {
      token?: unknown;
      signatureDataUrl?: unknown;
      acceptedTerms?: unknown;
    };
    const token =
      typeof body.token === "string"
        ? body.token
        : (request.nextUrl.searchParams.get("t") ?? "");

    const forwardedFor = request.headers.get("x-forwarded-for");
    const signerIp = forwardedFor
      ? forwardedFor.split(",")[0]?.trim() ?? null
      : null;
    const signerUserAgent = request.headers.get("user-agent");

    const result = await signOrderAgreementPublic({
      bookingCode: code,
      token,
      signatureDataUrl: body.signatureDataUrl,
      acceptedTerms: body.acceptedTerms,
      signerIp,
      signerUserAgent,
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal menyimpan tanda tangan surat perjanjian.",
      },
      { status: 400 }
    );
  }
}
