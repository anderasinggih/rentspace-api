import { PaymentsSettingsPanel } from "@/components/settings/payments-settings-panel";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { getPaymentsSettingsData } from "@/services/qris-settings.service";

export const dynamic = "force-dynamic";

export default async function SettingsPaymentsPage() {
  const { allowed } = await requirePagePermission("settings.view");

  if (!allowed) {
    return <AccessDeniedView />;
  }

  const data = await getPaymentsSettingsData();

  return (
    <PaymentsSettingsPanel
      initialMethods={data.methods}
      initialStaticQris={data.staticQris}
      initialStaticQrisError={data.staticQrisError}
      initialOcrAutoValidate={data.ocrAutoValidate}
      initialOcrMaxAutoAmount={data.ocrMaxAutoAmount}
    />
  );
}
