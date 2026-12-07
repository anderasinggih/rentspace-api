import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth";
import { resolveAllowedLandingPath } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requireAdminSession();
  redirect(
    resolveAllowedLandingPath(
      user.preferences.defaultLandingPath,
      user.permissions
    )
  );
}
