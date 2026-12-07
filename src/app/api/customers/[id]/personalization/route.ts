import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers } from "@/db/schema";
import {
  getMysqlErrorMessage,
  requireApiPermission,
} from "@/lib/api-auth";
import { getCustomerProfileHref } from "@/lib/route-slugs";
import { recordActivity } from "@/services/activity.service";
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
  const { session, errorResponse } =
    await requireApiPermission("customers.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const customerId = Number(id);
    const body = (await request.json()) as Record<string, unknown>;
    const personalization = await updateCustomerPersonalization(customerId, {
      primaryPurposeCode: body.primaryPurposeCode,
      preferredCommunicationStyle: body.preferredCommunicationStyle,
      preferredModelHint: body.preferredModelHint,
      personalizationSummary: body.personalizationSummary,
      marketingAngle: body.marketingAngle,
    });
    const [cust] = await db
      .select({ fullNameKtp: customers.fullNameKtp, phone: customers.phone })
      .from(customers)
      .where(eq(customers.id, customerId))
      .limit(1);
    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "customers",
      action: "customer.personalization_updated",
      entityType: "customer",
      entityId: cust?.phone ?? String(customerId),
      entityLabel: cust?.fullNameKtp ?? `Penyewa #${customerId}`,
      entityHref: cust ? getCustomerProfileHref(cust.phone) : null,
      summary: `Memperbarui profil personalisasi ${cust?.fullNameKtp ?? `#${customerId}`}`,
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
  const { session, errorResponse } =
    await requireApiPermission("customers.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const customerId = Number(id);
    const body = (await request.json()) as { action?: unknown; goal?: unknown };
    const action = String(body.action ?? "");

    if (action === "analyze") {
      const personalization =
        await analyzeCustomerPersonalizationWithAi(customerId);
      const [cust] = await db
        .select({ fullNameKtp: customers.fullNameKtp, phone: customers.phone })
        .from(customers)
        .where(eq(customers.id, customerId))
        .limit(1);
      await recordActivity({
        actorType: "ai",
        actorUserId: session.userId,
        actorName: `Gemini AI (dipicu ${session.displayName})`,
        module: "customers",
        action: "customer.personalization_ai_analyzed",
        entityType: "customer",
        entityId: cust?.phone ?? String(customerId),
        entityLabel: cust?.fullNameKtp ?? `Penyewa #${customerId}`,
        entityHref: cust ? getCustomerProfileHref(cust.phone) : null,
        summary: `Menganalisis personalisasi AI untuk ${cust?.fullNameKtp ?? `#${customerId}`}`,
      });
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
