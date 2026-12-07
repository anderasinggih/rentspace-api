interface MysqlLikeError {
  code?: unknown;
  errno?: unknown;
  sqlMessage?: unknown;
  message?: unknown;
  cause?: unknown;
}

function collectErrorChain(error: unknown, maxDepth = 5): MysqlLikeError[] {
  const chain: MysqlLikeError[] = [];
  let current: unknown = error;
  let depth = 0;
  while (current && typeof current === "object" && depth < maxDepth) {
    const candidate = current as MysqlLikeError;
    chain.push(candidate);
    current = candidate.cause;
    depth += 1;
  }
  return chain;
}

export function getMysqlErrorMessage(
  error: unknown,
  fallbackMessage: string
): string {
  const chain = collectErrorChain(error);

  for (const item of chain) {
    const code = typeof item.code === "string" ? item.code : "";
    const errno = typeof item.errno === "number" ? item.errno : -1;
    const text = [
      typeof item.sqlMessage === "string" ? item.sqlMessage : "",
      typeof item.message === "string" ? item.message : "",
    ]
      .filter(Boolean)
      .join(" ");

    if (
      code === "ER_DUP_ENTRY" ||
      errno === 1062 ||
      text.includes("Duplicate entry")
    ) {
      return "Data dengan kode atau nilai unik tersebut sudah terdaftar.";
    }

    if (
      code === "ER_ROW_IS_REFERENCED_2" ||
      code === "ER_ROW_IS_REFERENCED" ||
      errno === 1451 ||
      errno === 1217 ||
      text.includes("a foreign key constraint fails")
    ) {
      return "Data tidak dapat dihapus karena masih digunakan oleh data lain yang berelasi.";
    }

    if (
      code === "ER_NO_REFERENCED_ROW_2" ||
      code === "ER_NO_REFERENCED_ROW" ||
      errno === 1452 ||
      errno === 1216
    ) {
      return "Data referensi tidak ditemukan atau sudah dihapus.";
    }

    if (code === "ER_DATA_TOO_LONG" || errno === 1406) {
      return "Panjang input melebihi batas maksimum kolom database.";
    }
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    const message = error.message.trim();
    if (
      message.startsWith("Failed query:") ||
      message.includes("SQLSTATE") ||
      message.includes("You have an error in your SQL syntax")
    ) {
      return fallbackMessage;
    }
    return message;
  }

  return fallbackMessage;
}
