import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth";
import { resolveAllowedLandingPath } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Panel — RentalPlus",
  robots: { index: false, follow: false },
};

export default async function AdminEntryPage() {
  const user = await requireAdminSession();
  redirect(
    resolveAllowedLandingPath(
      user.preferences.defaultLandingPath,
      user.permissions
    )
  );
}
