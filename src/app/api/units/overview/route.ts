import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import { getUnitsOverviewData } from "@/lib/inventory";

export async function GET() {
  const { errorResponse } = await requireApiAdmin();
  if (errorResponse) {
    return errorResponse;
  }

  const data = await getUnitsOverviewData();
  return NextResponse.json(data);
}
