import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import {
  createUserAccount,
  deleteUserAccount,
  listUsersWithRoles,
  updateUserAccount,
} from "@/services/access-control.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("users.manage");
  if (errorResponse) {
    return errorResponse;
  }
  const items = await listUsersWithRoles();
  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("users.manage");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = await createUserAccount({
      username: body.username,
      displayName: body.displayName,
      password: body.password,
      roleId: body.roleId,
    });
    const items = await listUsersWithRoles();
    return NextResponse.json({ ok: true, id, items }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal membuat akun pengguna.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("users.manage");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    await updateUserAccount(
      {
        id: body.id,
        displayName: body.displayName,
        roleId: body.roleId,
        isActive: body.isActive !== false,
        newPassword: body.newPassword,
      },
      session.userId
    );
    const items = await listUsersWithRoles();
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui akun pengguna.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("users.manage");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const id = request.nextUrl.searchParams.get("id");
    await deleteUserAccount(id, session.userId);
    const items = await listUsersWithRoles();
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus akun pengguna.") },
      { status: 400 }
    );
  }
}
