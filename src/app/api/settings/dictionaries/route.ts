import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import {
  createPaymentMethod,
  listPaymentMethods,
  updatePaymentMethod,
} from "@/services/dictionary.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("settings.view");
  if (errorResponse) {
    return errorResponse;
  }

  const methods = await listPaymentMethods();
  return NextResponse.json({ methods });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("settings.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const methods = await createPaymentMethod(body);
    return NextResponse.json({ ok: true, methods }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(error, "Gagal menambah metode pembayaran."),
      },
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
    const methods = await updatePaymentMethod(body);
    return NextResponse.json({ ok: true, methods });
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(
          error,
          "Gagal memperbarui metode pembayaran."
        ),
      },
      { status: 400 }
    );
  }
}
