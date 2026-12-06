import "server-only";
import { NextResponse } from "next/server";
import { getAdminSession } from "./auth";
import type { SessionPayload } from "./session-token";

export async function requireApiAdmin(): Promise<
  { session: SessionPayload; errorResponse: null } | { session: null; errorResponse: NextResponse }
> {
  const session = await getAdminSession();
  if (!session) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: "Sesi admin tidak valid." },
        { status: 401 }
      ),
    };
  }
  return { session, errorResponse: null };
}

export function getMysqlErrorMessage(error: unknown, fallbackMessage: string): string {
  if (error instanceof Error) {
    if (error.message.includes("Duplicate entry")) {
      return "Data dengan kode atau nilai unik tersebut sudah terdaftar.";
    }
    if (error.message.includes("foreign key constraint fails")) {
      return "Data masih dipakai oleh relasi lain dan tidak dapat dihapus.";
    }
    return error.message;
  }
  return fallbackMessage;
}
