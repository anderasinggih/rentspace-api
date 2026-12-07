import { NextRequest, NextResponse } from "next/server";
import { requireApiAnyPermission } from "@/lib/api-auth";
import { getCustomerFullProfile } from "@/services/customer-profile.service";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireApiAnyPermission([
    "customers.view",
    "chat.view",
  ]);
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const customerIdRaw = request.nextUrl.searchParams.get("customerId");
    const conversationIdRaw =
      request.nextUrl.searchParams.get("conversationId");

    const profile = await getCustomerFullProfile({
      customerId: customerIdRaw ? Number(customerIdRaw) : null,
      conversationId: conversationIdRaw ? Number(conversationIdRaw) : null,
    });

    return NextResponse.json({ profile });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memuat profil pelanggan.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
