import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { CustomerProfilePage } from "@/components/shared/customer-profile-page";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import { getCustomerFullProfile } from "@/services/customer-profile.service";

export const dynamic = "force-dynamic";

interface ChatProfilePageProps {
  params: Promise<{ id: string }>;
}

export default async function ChatProfilePage({
  params,
}: ChatProfilePageProps) {
  const [{ id }, { user, allowed }] = await Promise.all([
    params,
    requirePagePermission("chat.view"),
  ]);
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Profil Kontak"
        subtitle="Profil kontak WhatsApp, media, & riwayat transaksi."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const conversationId = Number(id);
  if (!Number.isInteger(conversationId) || conversationId <= 0) {
    notFound();
  }

  let profile;
  try {
    profile = await getCustomerFullProfile({ conversationId });
  } catch {
    notFound();
  }

  const title =
    profile.customer?.fullNameKtp ??
    profile.conversation?.displayName ??
    profile.conversation?.phone ??
    "Profil Kontak";

  return (
    <AppShell
      title={title}
      subtitle="Profil kontak WhatsApp, level CRM, media, & riwayat transaksi."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <CustomerProfilePage
        initialProfile={profile}
        canEditCustomer={hasPermission(user.permissions, "customers.write")}
        canReplyChat={hasPermission(user.permissions, "chat.reply")}
        backHref={`/chat?conversationId=${conversationId}`}
        backLabel="Kembali ke Chat"
      />
    </AppShell>
  );
}
