import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { getUnitsOverviewData } from "@/services/inventory.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("units.view");
  if (errorResponse) {
    return errorResponse;
  }

  const data = await getUnitsOverviewData();
  return NextResponse.json(data);
}
