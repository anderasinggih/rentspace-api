import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiAdmin } from "@/lib/api-auth";
import { AuthServiceError, updateAdminAccount } from "@/services/auth.service";

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } = await requireApiAdmin();
  if (errorResponse || !session) {
    return (
      errorResponse ??
      NextResponse.json({ error: "Sesi admin tidak valid." }, { status: 401 })
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const result = await updateAdminAccount(session.userId, body);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const status = error instanceof AuthServiceError ? error.status : 400;
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui akun admin.") },
      { status }
    );
  }
}
