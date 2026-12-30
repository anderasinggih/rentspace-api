import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import {
  createUserAccount,
  deleteUserAccount,
  listUsersWithRoles,
  updateUserAccount,
} from "@/services/access-control.service";
import { recordActivity } from "@/services/activity.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("users.manage");
  if (errorResponse) {
    return errorResponse;
  }
  const items = await listUsersWithRoles();
  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("users.manage");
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
      branchScope: body.branchScope,
      branchIds: body.branchIds,
    });
    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "access",
      action: "user.created",
      entityType: "user",
      entityId: String(body.username ?? id),
      entityLabel: String(body.displayName ?? body.username ?? id),
      entityHref: "/settings/access",
      summary: `Menambahkan akun pengguna baru "${String(body.displayName ?? body.username)}"`,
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
        branchScope: body.branchScope,
        branchIds: body.branchIds,
        newPassword: body.newPassword,
      },
      session.userId
    );
    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "access",
      action: "user.updated",
      entityType: "user",
      entityId: String(body.id ?? ""),
      entityLabel: String(body.displayName ?? `User #${body.id}`),
      entityHref: "/settings/access",
      summary: `Memperbarui akun pengguna "${String(body.displayName ?? `#${body.id}`)}"`,
    });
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
    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "access",
      action: "user.deleted",
      entityType: "user",
      entityId: String(id ?? ""),
      entityLabel: `User #${id ?? ""}`,
      entityHref: "/settings/access",
      summary: `Menghapus akun pengguna #${id ?? ""}`,
    });
    const items = await listUsersWithRoles();
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus akun pengguna.") },
      { status: 400 }
    );
  }
}
