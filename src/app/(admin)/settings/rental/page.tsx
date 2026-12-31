import { FirstPartySignatureCard } from "@/components/settings/first-party-signature-card";
import { SettingsGroupPage } from "@/components/settings/settings-page-layout";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { hasFirstPartySignature } from "@/services/agreement.service";

export const dynamic = "force-dynamic";

export default async function SettingsRentalPage() {
  const { user } = await requirePagePermission("settings.view");
  const initialHasSignature = hasFirstPartySignature();

  return (
    <SettingsGroupPage
      group="rental_rules"
      extraContent={
        <FirstPartySignatureCard
          initialHasSignature={initialHasSignature}
          canWrite={hasPermission(user.permissions, "settings.write")}
        />
      }
    />
  );
}
