import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import {
  createOrderInspection,
  listOrderInspections,
} from "@/services/inspection.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const { errorResponse } = await requireApiPermission("orders.view");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const items = await listOrderInspections(id);
    return NextResponse.json({ items });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memuat inspeksi unit.") },
      { status: 400 }
    );
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { session, errorResponse } =
    await requireApiPermission("orders.process");
  if (errorResponse || !session) {
    return (
      errorResponse ??
      NextResponse.json({ error: "Sesi admin tidak valid." }, { status: 401 })
    );
  }

  try {
    const { id } = await context.params;
    const formData = await request.formData();
    const items = await createOrderInspection({
      rawOrderId: id,
      formData,
      actorName: session.displayName,
    });
    return NextResponse.json({ ok: true, items }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menyimpan inspeksi unit.") },
      { status: 400 }
    );
  }
}
