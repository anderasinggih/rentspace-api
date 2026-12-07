import { NextRequest, NextResponse } from "next/server";
import {
  getMysqlErrorMessage,
  requireApiAnyPermission,
  requireApiPermission,
} from "@/lib/api-auth";
import { recordActivity } from "@/services/activity.service";
import {
  createCrmStatus,
  createRentalPurpose,
  deleteCrmLevel,
  deleteCrmStatus,
  deleteRentalPurpose,
  listCrmLevels,
  listCrmStatuses,
  listRentalPurposes,
  resetProgressiveCrmLevels,
  updateCrmStatus,
  updateRentalPurpose,
  upsertCrmLevel,
} from "@/services/crm-config.service";

async function loadCrmConfigPayload() {
  const [statuses, levels, purposes] = await Promise.all([
    listCrmStatuses(true),
    listCrmLevels(),
    listRentalPurposes(true),
  ]);
  return { statuses, levels, purposes };
}

export async function GET() {
  const { errorResponse } = await requireApiAnyPermission([
    "settings.view",
    "customers.view",
    "orders.view",
  ]);
  if (errorResponse) {
    return errorResponse;
  }

  return NextResponse.json(await loadCrmConfigPayload());
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("settings.write");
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
    } else if (kind === "purpose") {
      await createRentalPurpose({
        code: body.code,
        label: body.label,
        colorTone: body.colorTone ?? "zinc",
        aiHint: body.aiHint,
        sortOrder:
          body.sortOrder !== undefined ? Number(body.sortOrder) : undefined,
      });
    } else {
      return NextResponse.json(
        { error: "Jenis aksi CRM tidak dikenali." },
        { status: 400 }
      );
    }

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "settings",
      action: `crm.${kind}_created`,
      entityType: `crm_${kind}`,
      entityId: String(body.code ?? body.levelNumber ?? kind),
      entityLabel: String(body.label ?? body.name ?? kind),
      entityHref: "/settings/crm",
      summary: `Menambahkan konfigurasi CRM (${kind}): ${String(body.label ?? body.name ?? body.maxLevel ?? "")}`.trim(),
    });

    return NextResponse.json({ ok: true, ...(await loadCrmConfigPayload()) });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menyimpan pengaturan CRM.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("settings.write");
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
    } else if (kind === "purpose") {
      await updateRentalPurpose({
        id: body.id,
        label: body.label,
        colorTone: body.colorTone ?? "zinc",
        aiHint: body.aiHint,
        isActive: body.isActive !== false,
        sortOrder: Number(body.sortOrder ?? 0),
      });
    } else {
      return NextResponse.json(
        { error: "Jenis aksi CRM tidak dikenali." },
        { status: 400 }
      );
    }

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "settings",
      action: `crm.${kind}_updated`,
      entityType: `crm_${kind}`,
      entityId: String(body.id ?? body.levelNumber ?? kind),
      entityLabel: String(body.label ?? body.name ?? kind),
      entityHref: "/settings/crm",
      summary: `Memperbarui konfigurasi CRM (${kind}): ${String(body.label ?? body.name ?? "")}`.trim(),
    });

    return NextResponse.json({ ok: true, ...(await loadCrmConfigPayload()) });
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(error, "Gagal memperbarui pengaturan CRM."),
      },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("settings.write");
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
    } else if (kind === "purpose") {
      await deleteRentalPurpose(id);
    } else {
      return NextResponse.json(
        { error: "Parameter kind wajib 'status', 'level', atau 'purpose'." },
        { status: 400 }
      );
    }

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "settings",
      action: `crm.${kind}_deleted`,
      entityType: `crm_${kind}`,
      entityId: String(id ?? ""),
      entityLabel: `${kind} #${id ?? ""}`,
      entityHref: "/settings/crm",
      summary: `Menghapus konfigurasi CRM (${kind} #${id ?? ""})`,
    });

    return NextResponse.json({ ok: true, ...(await loadCrmConfigPayload()) });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus data CRM.") },
      { status: 400 }
    );
  }
}
