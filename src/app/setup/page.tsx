import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { hasAnyAdminUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const initialized = await hasAnyAdminUser();
  if (initialized) {
    redirect("/admin/login");
  }
  return <AuthForm mode="setup" />;
}
