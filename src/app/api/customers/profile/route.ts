import { NextRequest, NextResponse } from "next/server";
import { getApiErrorStatus, requireApiAnyPermission } from "@/lib/api-auth";
import { assertConversationBranchAccess } from "@/services/branch-guard.service";
import { getCustomerFullProfile } from "@/services/customer-profile.service";

export async function GET(request: NextRequest) {
  const { session, errorResponse } = await requireApiAnyPermission([
    "customers.view",
    "chat.view",
  ]);
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const customerIdRaw = request.nextUrl.searchParams.get("customerId");
    const conversationIdRaw =
      request.nextUrl.searchParams.get("conversationId");
    const conversationId = conversationIdRaw ? Number(conversationIdRaw) : null;

    if (conversationId !== null) {
      await assertConversationBranchAccess(session, conversationId);
    }

    const profile = await getCustomerFullProfile({
      customerId: customerIdRaw ? Number(customerIdRaw) : null,
      conversationId,
      allowedBranchIds: session.allowedBranchIds,
    });

    return NextResponse.json({ profile });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memuat profil pelanggan.";
    return NextResponse.json(
      { error: message },
      { status: getApiErrorStatus(error) }
    );
  }
}
