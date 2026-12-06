import { asc } from "drizzle-orm";
import { SettingsManager } from "@/components/settings-manager";
import { db } from "@/db";
import {
  financialCategories,
  orderStatuses,
  paymentMethods,
} from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { listSettingsWithCatalog } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function PengaturanPage() {
  await requireAdminSession();

  const [initialSettings, initialStatuses, initialMethods, initialCategories] =
    await Promise.all([
      listSettingsWithCatalog(),
      db.select().from(orderStatuses).orderBy(asc(orderStatuses.sortOrder)),
      db.select().from(paymentMethods).orderBy(asc(paymentMethods.sortOrder)),
      db.select().from(financialCategories).orderBy(asc(financialCategories.id)),
    ]);

  return (
    <SettingsManager
      initialSettings={initialSettings}
      initialStatuses={initialStatuses}
      initialMethods={initialMethods}
      initialCategories={initialCategories}
    />
  );
}
