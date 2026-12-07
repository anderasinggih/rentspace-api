import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { recordActivity } from "@/services/activity.service";
import {
  readOrderAgreementPdf,
  sendAgreementPdfToWhatsApp,
} from "@/services/agreement.service";

interface OrderAgreementRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: NextRequest,
  context: OrderAgreementRouteContext
) {
  const { errorResponse } = await requireApiPermission("orders.view");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const { buffer, downloadFileName } = await readOrderAgreementPdf(
      Number(id)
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
            : "Gagal memuat PDF surat perjanjian.",
      },
      { status: 404 }
    );
  }
}

export async function POST(
  _request: NextRequest,
  context: OrderAgreementRouteContext
) {
  const { session, errorResponse } =
    await requireApiPermission("orders.process");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const orderId = Number(id);
    const result = await sendAgreementPdfToWhatsApp(orderId);

    if (!result.sent) {
      return NextResponse.json(
        { error: result.error ?? "Gagal mengirim PDF perjanjian ke WhatsApp." },
        { status: 400 }
      );
    }

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "orders",
      action: "order.agreement_pdf_resent",
      entityType: "order",
      entityId: String(orderId),
      entityLabel: `Order #${orderId}`,
      entityHref: `/orders/${orderId}/invoice`,
      summary: `Mengirim ulang PDF surat perjanjian transaksi #${orderId} ke WhatsApp penyewa`,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal mengirim ulang PDF surat perjanjian.",
      },
      { status: 400 }
    );
  }
}
