import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { recordActivity } from "@/services/activity.service";
import {
  deleteFirstPartySignature,
  getFirstPartySignatureBuffer,
  saveFirstPartySignature,
} from "@/services/agreement.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("settings.view");
  if (errorResponse) {
    return errorResponse;
  }

  const buffer = getFirstPartySignatureBuffer();
  if (!buffer) {
    return NextResponse.json(
      { error: "Tanda tangan Pihak Pertama belum diatur." },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, no-store",
    },
  });
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("settings.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as { signatureDataUrl?: unknown };
    saveFirstPartySignature(body.signatureDataUrl);

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "settings",
      action: "settings.agreement_signature_updated",
      entityType: "settings",
      entityId: "agreement_first_party_signature",
      entityLabel: "TTD Pihak Pertama",
      entityHref: "/settings/rental",
      summary: "Memperbarui tanda tangan Pihak Pertama untuk surat perjanjian",
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal menyimpan tanda tangan Pihak Pertama.",
      },
      { status: 400 }
    );
  }
}

export async function DELETE() {
  const { session, errorResponse } =
    await requireApiPermission("settings.write");
  if (errorResponse) {
    return errorResponse;
  }

  deleteFirstPartySignature();
  await recordActivity({
    actorType: "admin",
    actorUserId: session.userId,
    actorName: session.displayName,
    module: "settings",
    action: "settings.agreement_signature_deleted",
    entityType: "settings",
    entityId: "agreement_first_party_signature",
    entityLabel: "TTD Pihak Pertama",
    entityHref: "/settings/rental",
    summary: "Menghapus tanda tangan Pihak Pertama untuk surat perjanjian",
  });

  return NextResponse.json({ ok: true });
}
