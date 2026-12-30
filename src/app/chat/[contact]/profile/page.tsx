import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { CustomerProfilePage } from "@/components/shared/customer-profile-page";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getChatThreadHref } from "@/lib/route-slugs";
import { resolveInitialTheme } from "@/lib/theme";
import { assertConversationBranchAccess } from "@/services/branch-guard.service";
import {
  getCustomerFullProfile,
  resolveConversationByRouteSegment,
} from "@/services/customer-profile.service";

export const dynamic = "force-dynamic";

interface ChatProfilePageProps {
  params: Promise<{ contact: string }>;
}

export default async function ChatProfilePage({
  params,
}: ChatProfilePageProps) {
  const [{ contact }, { user, allowed }] = await Promise.all([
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
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const resolved = await resolveConversationByRouteSegment(contact, "profile");
  if (!resolved) {
    notFound();
  }
  if (resolved.redirectTo) {
    redirect(resolved.redirectTo);
  }

  let profile;
  try {
    await assertConversationBranchAccess(user, resolved.conversationId);
    profile = await getCustomerFullProfile({
      conversationId: resolved.conversationId,
    });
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
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <CustomerProfilePage
        initialProfile={profile}
        canEditCustomer={hasPermission(user.permissions, "customers.write")}
        canReplyChat={hasPermission(user.permissions, "chat.reply")}
        backHref={getChatThreadHref({
          phone: resolved.phone,
          waJid: resolved.waJid,
        })}
        backLabel="Kembali ke Chat"
      />
    </AppShell>
  );
}
