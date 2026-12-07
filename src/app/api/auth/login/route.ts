import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage } from "@/lib/api-auth";
import { AuthServiceError, loginAdmin } from "@/services/auth.service";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const result = await loginAdmin(body);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const status = error instanceof AuthServiceError ? error.status : 400;
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal login.") },
      { status }
    );
  }
}
