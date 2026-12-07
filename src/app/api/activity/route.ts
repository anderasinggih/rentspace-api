import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { listActivityFeed } from "@/services/activity.service";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("activity.view");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const params = request.nextUrl.searchParams;
    const pageRaw = params.get("page");
    const limitRaw = params.get("limit");

    const data = await listActivityFeed({
      module: params.get("module"),
      actorType: params.get("actorType"),
      search: params.get("search"),
      startDate: params.get("startDate"),
      endDate: params.get("endDate"),
      page: pageRaw ? Number(pageRaw) : 1,
      limit: limitRaw ? Number(limitRaw) : 40,
    });

    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memuat riwayat aktivitas.",
      },
      { status: 400 }
    );
  }
}
