import { PublicInvoiceView } from "@/components/orders/public-invoice-view";
import { getPublicOrderInvoiceByCode } from "@/services/invoice.service";

export const dynamic = "force-dynamic";

interface PublicInvoicePageProps {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ t?: string }>;
}

export default async function PublicInvoicePage({
  params,
  searchParams,
}: PublicInvoicePageProps) {
  const [{ code }, { t }] = await Promise.all([params, searchParams]);
  const token = typeof t === "string" ? t : "";

  const result = await getPublicOrderInvoiceByCode(code, token)
    .then((data) => ({ data, error: null as string | null }))
    .catch((error: unknown) => ({
      data: null,
      error:
        error instanceof Error
          ? error.message
          : "Invoice tidak ditemukan atau tautan tidak valid.",
    }));

  if (!result.data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f5f7] px-4 text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7]">
        <div className="max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-center space-y-2 dark:border-zinc-800 dark:bg-[#1c1c1e]">
          <p className="text-sm font-semibold">Tautan Invoice Tidak Valid</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {result.error}
          </p>
        </div>
      </div>
    );
  }

  return <PublicInvoiceView initialData={result.data} token={token} />;
}
