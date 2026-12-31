import { NextResponse } from "next/server";
import {
  getApiErrorStatus,
  getMysqlErrorMessage,
  requireApiPermission,
} from "@/lib/api-auth";
import { getPendingClockInBanner } from "@/services/attendance.service";

export async function GET() {
  const { session, errorResponse } =
    await requireApiPermission("attendance.view");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const data = await getPendingClockInBanner(session.userId);
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(error, "Gagal memeriksa status absensi."),
      },
      { status: getApiErrorStatus(error) }
    );
  }
}
