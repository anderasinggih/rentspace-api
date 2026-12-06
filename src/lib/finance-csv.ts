export interface FinanceLedgerExportRow {
  id: number;
  transactionDate: string;
  branchName: string;
  categoryName: string;
  direction: "income" | "expense";
  amount: number;
  description: string;
  bookingCode: string | null;
  isSystemGenerated: boolean;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatFinanceLedgerCsv(rows: FinanceLedgerExportRow[]): string {
  const header = [
    "ID",
    "Tanggal",
    "Cabang",
    "Kategori",
    "Arus",
    "Nominal",
    "Sumber",
    "Kode Booking",
    "Keterangan",
  ];

  const lines = [header.map(escapeCsvCell).join(",")];

  for (const row of rows) {
    lines.push(
      [
        row.id,
        row.transactionDate,
        row.branchName,
        row.categoryName,
        row.direction === "income" ? "Pemasukan" : "Pengeluaran",
        row.amount,
        row.isSystemGenerated ? "Sistem Order" : "Manual",
        row.bookingCode ?? "-",
        row.description,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  return lines.join("\n");
}
