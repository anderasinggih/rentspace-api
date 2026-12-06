import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getAdminSession, hasAnyAdminUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const initialized = await hasAnyAdminUser();
  if (!initialized) {
    redirect("/setup");
  }
  const session = await getAdminSession();
  if (session) {
    redirect("/");
  }
  return <AuthForm mode="login" />;
}
