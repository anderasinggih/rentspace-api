import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { CustomerProfilePage } from "@/components/shared/customer-profile-page";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { getAdminChatFontSize } from "@/services/admin-preference.service";
import { getCustomerFullProfile } from "@/services/customer-profile.service";

export const dynamic = "force-dynamic";

interface CustomerDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function CustomerDetailPage({
  params,
}: CustomerDetailPageProps) {
  const [{ id }, session, initialTheme] = await Promise.all([
    params,
    requireAdminSession(),
    resolveInitialTheme(),
  ]);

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

  const initialChatFontSize = await getAdminChatFontSize(session.userId);

  return (
    <AppShell
      title={profile.customer?.fullNameKtp ?? "Profil Penyewa"}
      subtitle="Data CRM, grup pelanggan, media WA, & riwayat transaksi lengkap."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <CustomerProfilePage
        initialProfile={profile}
        initialChatFontSize={initialChatFontSize}
        backHref="/customers"
        backLabel="Kembali ke CRM Penyewa"
      />
    </AppShell>
  );
}
