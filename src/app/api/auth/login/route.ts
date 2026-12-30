import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage } from "@/lib/api-auth";
import {
  assertLoginRateAllowed,
  clearLoginFailures,
  recordLoginFailure,
} from "@/lib/login-rate-limit";
import { AuthServiceError, loginAdmin } from "@/services/auth.service";

function buildRateLimitKey(request: NextRequest, rawUsername: unknown): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local";
  const username =
    typeof rawUsername === "string" ? rawUsername.trim().toLowerCase() : "";
  return `${ip}:${username}`;
}

export async function POST(request: NextRequest) {
  let rateKey = "";
  try {
    const body = (await request.json()) as Record<string, unknown>;
    rateKey = buildRateLimitKey(request, body.username);
    assertLoginRateAllowed(rateKey);

    const result = await loginAdmin(body);
    clearLoginFailures(rateKey);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof AuthServiceError && error.status === 401 && rateKey) {
      recordLoginFailure(rateKey);
    }
    const isRateLimited =
      error instanceof Error && error.message.includes("Terlalu banyak");
    const status = isRateLimited
      ? 429
      : error instanceof AuthServiceError
        ? error.status
        : 400;
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal login.") },
      { status }
    );
  }
}
