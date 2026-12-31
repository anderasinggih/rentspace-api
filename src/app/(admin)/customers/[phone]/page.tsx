import { notFound, redirect } from "next/navigation";
import { CustomerProfilePage } from "@/components/shared/customer-profile-page";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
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

  if (!allowed) {
    return <AccessDeniedView />;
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
    <CustomerProfilePage
      initialProfile={profile}
      canEditCustomer={hasPermission(user.permissions, "customers.write")}
      canReplyChat={hasPermission(user.permissions, "chat.reply")}
      backHref="/customers"
      backLabel="Kembali"
    />
  );
}
