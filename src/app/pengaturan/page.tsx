import { asc } from "drizzle-orm";
import { SettingsManager } from "@/components/settings-manager";
import { db } from "@/db";
import { paymentMethods } from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { listSettingsWithCatalog } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function PengaturanPage() {
  await requireAdminSession();

  const [initialSettings, initialMethods] = await Promise.all([
    listSettingsWithCatalog(),
    db.select().from(paymentMethods).orderBy(asc(paymentMethods.sortOrder)),
  ]);

  return (
    <SettingsManager
      initialSettings={initialSettings}
      initialMethods={initialMethods}
    />
  );
}
