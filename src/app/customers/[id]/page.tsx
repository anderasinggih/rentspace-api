import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { CustomerProfilePage } from "@/components/shared/customer-profile-page";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import { getCustomerFullProfile } from "@/services/customer-profile.service";

export const dynamic = "force-dynamic";

interface CustomerDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function CustomerDetailPage({
  params,
}: CustomerDetailPageProps) {
  const [{ id }, { user, allowed }] = await Promise.all([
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
        subtitle="Data CRM, peringkat level, media WA, & riwayat transaksi."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const customerId = Number(id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    notFound();
  }

  let profile;
  try {
    profile = await getCustomerFullProfile({ customerId });
  } catch {
    notFound();
  }

  return (
    <AppShell
      title={profile.customer?.fullNameKtp ?? "Profil Penyewa"}
      subtitle="Data CRM, peringkat level, media WA, & riwayat transaksi."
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
