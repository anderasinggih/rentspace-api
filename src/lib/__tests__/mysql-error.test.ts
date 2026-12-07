import { describe, expect, it } from "vitest";
import { getMysqlErrorMessage } from "@/lib/mysql-error";

describe("getMysqlErrorMessage", () => {
  it("translates DrizzleQueryError wrapping MySQL ER_ROW_IS_REFERENCED_2 (1451)", () => {
    const mysqlCause = Object.assign(
      new Error(
        "Cannot delete or update a parent row: a foreign key constraint fails (`rentalplus`.`units`, CONSTRAINT `units_branch_id_branches_id_fk`)"
      ),
      { code: "ER_ROW_IS_REFERENCED_2", errno: 1451 }
    );
    const drizzleError = new Error(
      "Failed query: delete from `branches` where `branches`.`id` = ?\nparams: 2",
      { cause: mysqlCause }
    );

    expect(getMysqlErrorMessage(drizzleError, "Gagal menghapus cabang.")).toBe(
      "Data tidak dapat dihapus karena masih digunakan oleh data lain yang berelasi."
    );
  });

  it("translates nested ER_DUP_ENTRY (1062)", () => {
    const drizzleError = new Error("Failed query: insert into `branches` ...", {
      cause: { code: "ER_DUP_ENTRY", errno: 1062 },
    });

    expect(getMysqlErrorMessage(drizzleError, "Gagal menambah cabang.")).toBe(
      "Data dengan kode atau nilai unik tersebut sudah terdaftar."
    );
  });

  it("never leaks raw Drizzle Failed query string when cause is unknown", () => {
    const drizzleError = new Error(
      "Failed query: delete from `branches` where `branches`.`id` = ?\nparams: 2"
    );

    expect(getMysqlErrorMessage(drizzleError, "Gagal menghapus cabang.")).toBe(
      "Gagal menghapus cabang."
    );
  });

  it("preserves explicit domain validation error messages", () => {
    const err = new Error(
      'Cabang "Area Unsoed" tidak dapat dihapus karena masih terhubung dengan 1 unit dan 2 transaksi.'
    );

    expect(getMysqlErrorMessage(err, "Gagal menghapus cabang.")).toBe(
      err.message
    );
  });
});
