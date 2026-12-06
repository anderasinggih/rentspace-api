import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await requireAdminSession();
  redirect("/monitoring");
}
