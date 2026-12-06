import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { CustomerProfilePage } from "@/components/shared/customer-profile-page";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { getAdminChatFontSize } from "@/services/admin-preference.service";
import { getCustomerFullProfile } from "@/services/customer-profile.service";

export const dynamic = "force-dynamic";

interface ChatProfilePageProps {
  params: Promise<{ id: string }>;
}

export default async function ChatProfilePage({
  params,
}: ChatProfilePageProps) {
  const [{ id }, session, initialTheme] = await Promise.all([
    params,
    requireAdminSession(),
    resolveInitialTheme(),
  ]);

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

  const initialChatFontSize = await getAdminChatFontSize(session.userId);

  const title =
    profile.customer?.fullNameKtp ??
    profile.conversation?.displayName ??
    profile.conversation?.phone ??
    "Profil Kontak";

  return (
    <AppShell
      title={title}
      subtitle="Profil kontak WhatsApp, media, pesan berbintang, & riwayat transaksi."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <CustomerProfilePage
        initialProfile={profile}
        initialChatFontSize={initialChatFontSize}
        backHref={`/chat?conversationId=${conversationId}`}
        backLabel="Kembali ke Chat"
      />
    </AppShell>
  );
}
