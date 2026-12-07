import { NextRequest, NextResponse } from "next/server";
import {
  getMysqlErrorMessage,
  requireApiAnyPermission,
  requireApiPermission,
} from "@/lib/api-auth";
import {
  createCrmStatus,
  deleteCrmLevel,
  deleteCrmStatus,
  listCrmLevels,
  listCrmStatuses,
  resetProgressiveCrmLevels,
  updateCrmStatus,
  upsertCrmLevel,
} from "@/services/crm-config.service";

export async function GET() {
  const { errorResponse } = await requireApiAnyPermission([
    "settings.view",
    "customers.view",
  ]);
  if (errorResponse) {
    return errorResponse;
  }

  const [statuses, levels] = await Promise.all([
    listCrmStatuses(true),
    listCrmLevels(),
  ]);
  return NextResponse.json({ statuses, levels });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("settings.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const kind = String(body.kind ?? "");

    if (kind === "status") {
      await createCrmStatus({
        code: body.code,
        label: body.label,
        colorTone: body.colorTone ?? "zinc",
        blocksBooking: Boolean(body.blocksBooking),
        isDefault: Boolean(body.isDefault),
        sortOrder:
          body.sortOrder !== undefined ? Number(body.sortOrder) : undefined,
      });
    } else if (kind === "level") {
      const rawMax = body.maxSpent;
      const maxSpent =
        rawMax === null || rawMax === undefined || String(rawMax).trim() === ""
          ? null
          : Number(rawMax);
      await upsertCrmLevel({
        levelNumber: Number(body.levelNumber),
        name: String(body.name ?? ""),
        minSpent: Number(body.minSpent),
        maxSpent,
        isActive: body.isActive !== false,
      });
    } else if (kind === "generate_levels") {
      await resetProgressiveCrmLevels(Number(body.maxLevel ?? 100));
    } else {
      return NextResponse.json(
        { error: "Jenis aksi CRM tidak dikenali." },
        { status: 400 }
      );
    }

    const [statuses, levels] = await Promise.all([
      listCrmStatuses(true),
      listCrmLevels(),
    ]);
    return NextResponse.json({ ok: true, statuses, levels });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menyimpan pengaturan CRM.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("settings.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const kind = String(body.kind ?? "");

    if (kind === "status") {
      await updateCrmStatus({
        id: body.id,
        label: body.label,
        colorTone: body.colorTone ?? "zinc",
        blocksBooking: Boolean(body.blocksBooking),
        isDefault: Boolean(body.isDefault),
        isActive: body.isActive !== false,
        sortOrder: Number(body.sortOrder ?? 0),
      });
    } else if (kind === "level") {
      const rawMax = body.maxSpent;
      const maxSpent =
        rawMax === null || rawMax === undefined || String(rawMax).trim() === ""
          ? null
          : Number(rawMax);
      await upsertCrmLevel({
        levelNumber: Number(body.levelNumber),
        name: String(body.name ?? ""),
        minSpent: Number(body.minSpent),
        maxSpent,
        isActive: body.isActive !== false,
      });
    } else {
      return NextResponse.json(
        { error: "Jenis aksi CRM tidak dikenali." },
        { status: 400 }
      );
    }

    const [statuses, levels] = await Promise.all([
      listCrmStatuses(true),
      listCrmLevels(),
    ]);
    return NextResponse.json({ ok: true, statuses, levels });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui pengaturan CRM.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("settings.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const kind = request.nextUrl.searchParams.get("kind");
    const id = request.nextUrl.searchParams.get("id");
    if (kind === "status") {
      await deleteCrmStatus(id);
    } else if (kind === "level") {
      await deleteCrmLevel(id);
    } else {
      return NextResponse.json(
        { error: "Parameter kind wajib 'status' atau 'level'." },
        { status: 400 }
      );
    }

    const [statuses, levels] = await Promise.all([
      listCrmStatuses(true),
      listCrmLevels(),
    ]);
    return NextResponse.json({ ok: true, statuses, levels });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus data CRM.") },
      { status: 400 }
    );
  }
}
