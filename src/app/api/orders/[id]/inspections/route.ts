import { asc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  orderInspections,
  orders,
  waConversations,
  waMessages,
} from "@/db/schema";
import { requireApiPermission } from "@/lib/api-auth";
import { saveChatMediaBuffer } from "@/lib/media-storage";
import { assertPositiveInt } from "@/lib/validation";
import { phone08ToWaJid } from "@/lib/whatsapp-format";
import {
  sendWaMediaMessage,
  sendWaTextMessage,
} from "@/services/wa-gateway.service";

export interface OrderInspectionDto {
  id: number;
  orderId: number;
  phase: "handover" | "return";
  batteryHealth: number | null;
  accessories: string[];
  physicalNotes: string | null;
  photoUrls: string[];
  sentToWhatsapp: boolean;
  actorName: string;
  createdAt: string;
}

function parseJsonStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

async function listOrderInspections(
  orderId: number
): Promise<OrderInspectionDto[]> {
  const rows = await db
    .select()
    .from(orderInspections)
    .where(eq(orderInspections.orderId, orderId))
    .orderBy(asc(orderInspections.id));

  return rows.map((row) => ({
    id: row.id,
    orderId: row.orderId,
    phase: row.phase,
    batteryHealth: row.batteryHealth,
    accessories: parseJsonStringArray(row.accessoriesJson),
    physicalNotes: row.physicalNotes,
    photoUrls: parseJsonStringArray(row.photoUrlsJson),
    sentToWhatsapp: row.sentToWhatsapp,
    actorName: row.actorName,
    createdAt: row.createdAt.toISOString(),
  }));
}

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
    const orderId = assertPositiveInt(id, "ID transaksi");
    const items = await listOrderInspections(orderId);
    return NextResponse.json({ items });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat inspeksi unit.";
    return NextResponse.json({ error: message }, { status: 400 });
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
    const orderId = assertPositiveInt(id, "ID transaksi");

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: {
        customer: true,
        items: {
          with: { unit: { with: { unitModel: true } } },
        },
      },
    });
    if (!order) {
      return NextResponse.json(
        { error: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    const formData = await request.formData();
    const rawPhase = String(formData.get("phase") ?? "").trim();
    if (rawPhase !== "handover" && rawPhase !== "return") {
      return NextResponse.json(
        { error: "Fase inspeksi harus 'handover' atau 'return'." },
        { status: 400 }
      );
    }

    const batteryRaw = String(formData.get("batteryHealth") ?? "").trim();
    let batteryHealth: number | null = null;
    if (batteryRaw.length > 0) {
      const parsedBh = Number.parseInt(batteryRaw, 10);
      if (!Number.isInteger(parsedBh) || parsedBh < 1 || parsedBh > 100) {
        return NextResponse.json(
          { error: "Battery Health harus berupa angka 1-100." },
          { status: 400 }
        );
      }
      batteryHealth = parsedBh;
    }

    const accessoriesRaw = String(formData.get("accessories") ?? "[]");
    const accessories = parseJsonStringArray(accessoriesRaw);
    const physicalNotes =
      String(formData.get("physicalNotes") ?? "").trim() || null;
    const shouldSendWa = String(formData.get("sendToWhatsapp") ?? "") === "1";

    const photoEntries = formData
      .getAll("photos")
      .filter((entry): entry is File => entry instanceof File && entry.size > 0)
      .slice(0, 4);

    const savedPhotos: Array<{
      buffer: Buffer;
      mimeType: string;
      fileName: string;
      mediaUrl: string;
    }> = [];

    for (const file of photoEntries) {
      if (file.size > 15 * 1024 * 1024) {
        return NextResponse.json(
          { error: `Ukuran foto "${file.name}" melebihi 15 MB.` },
          { status: 400 }
        );
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const stored = await saveChatMediaBuffer({
        buffer,
        mimeType: file.type || "image/jpeg",
        originalName: file.name || "inspeksi.jpg",
      });
      savedPhotos.push({
        buffer,
        mimeType: stored.mimeType,
        fileName: stored.displayFileName,
        mediaUrl: stored.mediaUrl,
      });
    }

    let sentToWhatsapp = false;
    if (shouldSendWa) {
      const targetJid = phone08ToWaJid(order.customer.phone);
      const unitSummary = order.items
        .map((item) => `${item.unit.unitModel.name} (${item.unit.unitCode})`)
        .join(", ");
      const phaseTitle =
        rawPhase === "handover"
          ? "Bukti Serah Terima Unit"
          : "Bukti Pengembalian Unit";
      const summaryLines = [
        `*${phaseTitle}* — \`${order.bookingCode}\``,
        `Unit: ${unitSummary}`,
        ...(batteryHealth !== null ? [`Battery Health: ${batteryHealth}%`] : []),
        ...(accessories.length > 0
          ? [`Kelengkapan: ${accessories.join(", ")}`]
          : []),
        ...(physicalNotes ? [`Kondisi: ${physicalNotes}`] : []),
      ];
      const summaryText = summaryLines.join("\n");

      const [conv] = await db
        .select({ id: waConversations.id })
        .from(waConversations)
        .where(eq(waConversations.waJid, targetJid))
        .limit(1);

      const waNow = new Date();
      if (savedPhotos.length === 0) {
        const sent = await sendWaTextMessage({
          target: targetJid,
          text: summaryText,
        });
        if (conv) {
          await db.insert(waMessages).values({
            conversationId: conv.id,
            externalId: sent.externalId,
            direction: "outbound",
            senderType: "admin",
            messageType: "text",
            body: summaryText,
            mediaUrl: null,
            deliveryStatus: "sent",
            errorMessage: null,
            createdAt: waNow,
          });
        }
      } else {
        for (let i = 0; i < savedPhotos.length; i += 1) {
          const photo = savedPhotos[i];
          const caption = i === 0 ? summaryText : "";
          const sent = await sendWaMediaMessage({
            target: targetJid,
            mediaType: "image",
            buffer: photo.buffer,
            mimeType: photo.mimeType,
            fileName: photo.fileName,
            caption,
          });
          if (conv) {
            await db.insert(waMessages).values({
              conversationId: conv.id,
              externalId: sent.externalId,
              direction: "outbound",
              senderType: "admin",
              messageType: "image",
              body: caption,
              mediaUrl: photo.mediaUrl,
              mediaMimeType: photo.mimeType,
              mediaFileName: photo.fileName,
              deliveryStatus: "sent",
              errorMessage: null,
              createdAt: new Date(waNow.getTime() + i),
            });
          }
        }
      }
      sentToWhatsapp = true;
    }

    await db.insert(orderInspections).values({
      orderId: order.id,
      phase: rawPhase,
      batteryHealth,
      accessoriesJson: JSON.stringify(accessories),
      physicalNotes,
      photoUrlsJson: JSON.stringify(savedPhotos.map((p) => p.mediaUrl)),
      sentToWhatsapp,
      actorName: session.displayName,
      createdAt: new Date(),
    });

    const items = await listOrderInspections(orderId);
    return NextResponse.json({ ok: true, items }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal menyimpan inspeksi unit.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
