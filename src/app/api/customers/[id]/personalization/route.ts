import { NextRequest, NextResponse } from "next/server";
import {
  getMysqlErrorMessage,
  requireApiPermission,
} from "@/lib/api-auth";
import {
  analyzeCustomerPersonalizationWithAi,
  generatePersonalizedMarketingDraft,
  updateCustomerPersonalization,
} from "@/services/personalization.service";

interface PersonalizationRouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(
  request: NextRequest,
  context: PersonalizationRouteContext
) {
  const { errorResponse } = await requireApiPermission("customers.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    const personalization = await updateCustomerPersonalization(Number(id), {
      primaryPurposeCode: body.primaryPurposeCode,
      preferredCommunicationStyle: body.preferredCommunicationStyle,
      preferredModelHint: body.preferredModelHint,
      personalizationSummary: body.personalizationSummary,
      marketingAngle: body.marketingAngle,
    });
    return NextResponse.json({ ok: true, personalization });
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(
          error,
          "Gagal memperbarui profil personalisasi penyewa."
        ),
      },
      { status: 400 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: PersonalizationRouteContext
) {
  const { errorResponse } = await requireApiPermission("customers.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as { action?: unknown; goal?: unknown };
    const action = String(body.action ?? "");

    if (action === "analyze") {
      const personalization = await analyzeCustomerPersonalizationWithAi(
        Number(id)
      );
      return NextResponse.json({ ok: true, personalization });
    }

    if (action === "draft_message") {
      const result = await generatePersonalizedMarketingDraft(
        Number(id),
        body.goal
      );
      return NextResponse.json({ ok: true, ...result });
    }

    return NextResponse.json(
      { error: 'Aksi wajib "analyze" atau "draft_message".' },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memproses personalisasi AI.",
      },
      { status: 400 }
    );
  }
}
