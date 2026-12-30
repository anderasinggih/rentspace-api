import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getAdminSession, hasAnyAdminUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Masuk Admin — RentalPlus",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  const initialized = await hasAnyAdminUser();
  if (!initialized) {
    redirect("/setup");
  }
  const session = await getAdminSession();
  if (session) {
    redirect("/admin");
  }
  return <AuthForm mode="login" />;
}
