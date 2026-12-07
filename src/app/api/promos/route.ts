import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import {
  createPromo,
  deletePromo,
  getPromosOverviewData,
  updatePromo,
} from "@/services/promo.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("promos.view");
  if (errorResponse) {
    return errorResponse;
  }
  const data = await getPromosOverviewData();
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("promos.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = await createPromo(body, session);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah promo.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("promos.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    await updatePromo(body, session);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui promo.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("promos.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    await deletePromo(request.nextUrl.searchParams.get("id"), session);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus promo.") },
      { status: 400 }
    );
  }
}
