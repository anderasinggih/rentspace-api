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
  const { errorResponse } = await requireApiPermission("roles.manage");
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
  const { errorResponse } = await requireApiPermission("roles.manage");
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
  const { errorResponse } = await requireApiPermission("roles.manage");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const id = request.nextUrl.searchParams.get("id");
    await deleteCustomRole(id);
    const items = await listRolesWithPermissions();
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus role.") },
      { status: 400 }
    );
  }
}
