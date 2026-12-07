import { NextRequest, NextResponse } from "next/server";
import {
  getMysqlErrorMessage,
  requireApiAnyPermission,
  requireApiPermission,
} from "@/lib/api-auth";
import {
  createRoleWithPermissions,
  deleteCustomRole,
  listRolesWithPermissions,
  updateRoleWithPermissions,
} from "@/services/access-control.service";
import { recordActivity } from "@/services/activity.service";

export async function GET() {
  const { errorResponse } = await requireApiAnyPermission([
    "roles.manage",
    "users.manage",
  ]);
  if (errorResponse) {
    return errorResponse;
  }
  const items = await listRolesWithPermissions();
  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("roles.manage");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = await createRoleWithPermissions({
      code: body.code,
      name: body.name,
      description: body.description,
      permissions: body.permissions,
    });
    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "access",
      action: "role.created",
      entityType: "role",
      entityId: String(body.code ?? id),
      entityLabel: String(body.name ?? body.code ?? id),
      entityHref: "/settings/access",
      summary: `Membuat role baru "${String(body.name ?? body.code ?? id)}"`,
    });
    const items = await listRolesWithPermissions();
    return NextResponse.json({ ok: true, id, items }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal membuat role baru.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("roles.manage");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    await updateRoleWithPermissions({
      id: body.id,
      name: body.name,
      description: body.description,
      permissions: body.permissions,
    });
    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "access",
      action: "role.updated",
      entityType: "role",
      entityId: String(body.id ?? ""),
      entityLabel: String(body.name ?? `Role #${body.id}`),
      entityHref: "/settings/access",
      summary: `Memperbarui hak akses role "${String(body.name ?? `#${body.id}`)}"`,
    });
    const items = await listRolesWithPermissions();
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui role.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("roles.manage");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const id = request.nextUrl.searchParams.get("id");
    await deleteCustomRole(id);
    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "access",
      action: "role.deleted",
      entityType: "role",
      entityId: String(id ?? ""),
      entityLabel: `Role #${id ?? ""}`,
      entityHref: "/settings/access",
      summary: `Menghapus role kustom #${id ?? ""}`,
    });
    const items = await listRolesWithPermissions();
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus role.") },
      { status: 400 }
    );
  }
}
