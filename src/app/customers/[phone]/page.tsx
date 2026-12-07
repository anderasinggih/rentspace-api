import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { CustomerProfilePage } from "@/components/shared/customer-profile-page";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import {
  getCustomerFullProfile,
  resolveCustomerByRouteSegment,
} from "@/services/customer-profile.service";

export const dynamic = "force-dynamic";

interface CustomerDetailPageProps {
  params: Promise<{ phone: string }>;
}

export default async function CustomerDetailPage({
  params,
}: CustomerDetailPageProps) {
  const [{ phone }, { user, allowed }] = await Promise.all([
    params,
    requirePagePermission("customers.view"),
  ]);
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Profil Penyewa"
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const resolved = await resolveCustomerByRouteSegment(phone);
  if (!resolved) {
    notFound();
  }
  if (resolved.redirectTo) {
    redirect(resolved.redirectTo);
  }

  let profile;
  try {
    profile = await getCustomerFullProfile({
      customerId: resolved.customerId,
    });
  } catch {
    notFound();
  }

  return (
    <AppShell
      title={profile.customer?.fullNameKtp ?? "Profil Penyewa"}
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <CustomerProfilePage
        initialProfile={profile}
        canEditCustomer={hasPermission(user.permissions, "customers.write")}
        canReplyChat={hasPermission(user.permissions, "chat.reply")}
        backHref="/customers"
        backLabel="Kembali ke CRM Penyewa"
      />
    </AppShell>
  );
}
