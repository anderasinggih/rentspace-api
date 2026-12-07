import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import {
  createCustomer,
  deleteCustomer,
  getCustomersOverviewData,
  summarizeCustomersOverview,
  updateCustomer,
} from "@/services/customer.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("customers.view");
  if (errorResponse) {
    return errorResponse;
  }
  const items = await getCustomersOverviewData();
  const summary = summarizeCustomersOverview(items);
  return NextResponse.json({ items, summary });
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("customers.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = await createCustomer(body, session);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah data penyewa.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("customers.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    await updateCustomer(body, session);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui data penyewa.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("customers.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    await deleteCustomer(request.nextUrl.searchParams.get("id"), session);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus data penyewa.") },
      { status: 400 }
    );
  }
}
