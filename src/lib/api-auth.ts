import "server-only";
import { NextResponse } from "next/server";
import {
  getAuthenticatedUserContext,
  type AuthenticatedUserContext,
} from "./auth";
import {
  hasAnyPermission,
  hasPermission,
  type PermissionKey,
} from "./rbac";

export async function requireApiAdmin(): Promise<
  | { session: AuthenticatedUserContext; errorResponse: null }
  | { session: null; errorResponse: NextResponse }
> {
  const user = await getAuthenticatedUserContext();
  if (!user) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: "Sesi akun tidak valid atau akun dinonaktifkan." },
        { status: 401 }
      ),
    };
  }
  return { session: user, errorResponse: null };
}

export async function requireApiPermission(
  permission: PermissionKey
): Promise<
  | { session: AuthenticatedUserContext; errorResponse: null }
  | { session: null; errorResponse: NextResponse }
> {
  const auth = await requireApiAdmin();
  if (auth.errorResponse || !auth.session) {
    return auth;
  }
  if (!hasPermission(auth.session.permissions, permission)) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: "Akun Anda tidak memiliki izin untuk aksi ini." },
        { status: 403 }
      ),
    };
  }
  return auth;
}

export async function requireApiAnyPermission(
  permissions: readonly PermissionKey[]
): Promise<
  | { session: AuthenticatedUserContext; errorResponse: null }
  | { session: null; errorResponse: NextResponse }
> {
  const auth = await requireApiAdmin();
  if (auth.errorResponse || !auth.session) {
    return auth;
  }
  if (!hasAnyPermission(auth.session.permissions, permissions)) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: "Akun Anda tidak memiliki izin untuk aksi ini." },
        { status: 403 }
      ),
    };
  }
  return auth;
}

export function getMysqlErrorMessage(
  error: unknown,
  fallbackMessage: string
): string {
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
