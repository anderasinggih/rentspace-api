import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function SettingsIndexPage() {
  const user = await requireAdminSession();
  if (hasPermission(user.permissions, "settings.view")) {
    redirect("/settings/general");
  }
  redirect("/settings/preferences");
}
