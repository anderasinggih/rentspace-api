import { relations } from "drizzle-orm";
import {
  boolean,
  datetime,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  varchar,
} from "drizzle-orm/mysql-core";
import { branches } from "./inventory";
import { orders, payments } from "./orders";

export const financialCategories = mysqlTable("financial_categories", {
  id: int("id").primaryKey().autoincrement(),
  code: varchar("code", { length: 48 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  direction: mysqlEnum("direction", ["income", "expense"]).notNull(),
  isSystem: boolean("is_system").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
});

export const financialTransactions = mysqlTable(
  "financial_transactions",
  {
    id: int("id").primaryKey().autoincrement(),
    branchId: int("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    categoryId: int("category_id")
      .notNull()
      .references(() => financialCategories.id, { onDelete: "restrict" }),
    orderId: int("order_id").references(() => orders.id, {
      onDelete: "set null",
    }),
    paymentId: int("payment_id").references(() => payments.id, {
      onDelete: "set null",
    }),
    direction: mysqlEnum("direction", ["income", "expense"]).notNull(),
    amount: int("amount").notNull(),
    description: text("description").notNull(),
    transactionDate: datetime("transaction_date").notNull(),
    createdAt: datetime("created_at").notNull(),
  },
  (table) => [
    index("fin_tx_branch_date_idx").on(table.branchId, table.transactionDate),
    index("fin_tx_dir_date_idx").on(table.direction, table.transactionDate),
  ]
);

export const financialCategoriesRelations = relations(
  financialCategories,
  ({ many }) => ({
    transactions: many(financialTransactions),
  })
);

export const financialTransactionsRelations = relations(
  financialTransactions,
  ({ one }) => ({
    branch: one(branches, {
      fields: [financialTransactions.branchId],
      references: [branches.id],
    }),
    financialCategory: one(financialCategories, {
      fields: [financialTransactions.categoryId],
      references: [financialCategories.id],
    }),
    order: one(orders, {
      fields: [financialTransactions.orderId],
      references: [orders.id],
    }),
    payment: one(payments, {
      fields: [financialTransactions.paymentId],
      references: [payments.id],
    }),
  })
);
