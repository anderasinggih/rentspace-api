import { relations } from "drizzle-orm";
import {
  boolean,
  datetime,
  index,
  int,
  longtext,
  mysqlEnum,
  mysqlTable,
  text,
  varchar,
} from "drizzle-orm/mysql-core";
import { customers, promos, rentalPurposes } from "./crm";
import { branches, unitPricingTiers, units } from "./inventory";

export const orderStatuses = mysqlTable("order_statuses", {
  id: int("id").primaryKey().autoincrement(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  label: varchar("label", { length: 80 }).notNull(),
  sortOrder: int("sort_order").notNull().default(0),
  isFinal: boolean("is_final").notNull().default(false),
  blocksSchedule: boolean("blocks_schedule").notNull().default(true),
  createdAt: datetime("created_at").notNull(),
});

export const paymentMethods = mysqlTable("payment_methods", {
  id: int("id").primaryKey().autoincrement(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  name: varchar("name", { length: 100 }).notNull(),
  accountInfo: text("account_info").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: int("sort_order").notNull().default(0),
});

export const orders = mysqlTable(
  "orders",
  {
    id: int("id").primaryKey().autoincrement(),
    bookingCode: varchar("booking_code", { length: 40 }).notNull().unique(),
    customerId: int("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    branchId: int("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    statusId: int("status_id")
      .notNull()
      .references(() => orderStatuses.id, { onDelete: "restrict" }),
    promoId: int("promo_id").references(() => promos.id, {
      onDelete: "restrict",
    }),
    rentalPurposeCode: varchar("rental_purpose_code", { length: 40 }).references(
      () => rentalPurposes.code,
      {
        onUpdate: "cascade",
        onDelete: "set null",
      }
    ),
    rentalPurposeDetail: varchar("rental_purpose_detail", { length: 200 }),
    source: mysqlEnum("source", ["whatsapp", "admin"]).notNull(),
    startAt: datetime("start_at").notNull(),
    endAt: datetime("end_at").notNull(),
    subtotalAmount: int("subtotal_amount").notNull(),
    discountAmount: int("discount_amount").notNull().default(0),
    penaltyAmount: int("penalty_amount").notNull().default(0),
    extraFeeAmount: int("extra_fee_amount").notNull().default(0),
    totalAmount: int("total_amount").notNull(),
    paidAmount: int("paid_amount").notNull().default(0),
    notes: text("notes"),
    handedOverAt: datetime("handed_over_at"),
    returnedAt: datetime("returned_at"),
    invoiceDueAt: datetime("invoice_due_at"),
    invoiceSentAt: datetime("invoice_sent_at"),
    createdAt: datetime("created_at").notNull(),
    updatedAt: datetime("updated_at").notNull(),
  },
  (table) => [
    index("orders_branch_schedule_idx").on(
      table.branchId,
      table.startAt,
      table.endAt
    ),
    index("orders_status_start_idx").on(table.statusId, table.startAt),
    index("orders_customer_created_idx").on(table.customerId, table.createdAt),
  ]
);

export const orderItems = mysqlTable("order_items", {
  id: int("id").primaryKey().autoincrement(),
  orderId: int("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  unitId: int("unit_id")
    .notNull()
    .references(() => units.id, { onDelete: "restrict" }),
  pricingTierId: int("pricing_tier_id").references(
    () => unitPricingTiers.id,
    { onDelete: "set null" }
  ),
  unitPrice: int("unit_price").notNull(),
  quantityHours: int("quantity_hours").notNull(),
  subtotal: int("subtotal").notNull(),
  createdAt: datetime("created_at").notNull(),
});

export const orderHistories = mysqlTable("order_histories", {
  id: int("id").primaryKey().autoincrement(),
  orderId: int("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  actorType: mysqlEnum("actor_type", ["admin", "ai", "system"]).notNull(),
  actorName: varchar("actor_name", { length: 120 }).notNull(),
  action: varchar("action", { length: 80 }).notNull(),
  diffJson: text("diff_json").notNull(),
  createdAt: datetime("created_at").notNull(),
});

export const promoUsages = mysqlTable("promo_usages", {
  id: int("id").primaryKey().autoincrement(),
  promoId: int("promo_id")
    .notNull()
    .references(() => promos.id, { onDelete: "restrict" }),
  customerId: int("customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "cascade" }),
  orderId: int("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  promoCodeSnapshot: varchar("promo_code_snapshot", { length: 64 }).notNull(),
  promoNameSnapshot: varchar("promo_name_snapshot", { length: 140 }).notNull(),
  discountTypeSnapshot: mysqlEnum("discount_type_snapshot", [
    "percent",
    "fixed",
  ]).notNull(),
  discountValueSnapshot: int("discount_value_snapshot").notNull(),
  discountAmount: int("discount_amount").notNull(),
  usedAt: datetime("used_at").notNull(),
});

export const payments = mysqlTable(
  "payments",
  {
    id: int("id").primaryKey().autoincrement(),
    orderId: int("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    paymentMethodId: int("payment_method_id")
      .notNull()
      .references(() => paymentMethods.id, { onDelete: "restrict" }),
    paymentType: mysqlEnum("payment_type", [
      "dp",
      "settlement",
      "penalty",
      "refund",
    ]).notNull(),
    amount: int("amount").notNull(),
    referenceNumber: varchar("reference_number", { length: 120 }),
    proofImageHash: varchar("proof_image_hash", { length: 32 }),
    fraudRiskScore: int("fraud_risk_score"),
    notes: text("notes"),
    paidAt: datetime("paid_at").notNull(),
    createdAt: datetime("created_at").notNull(),
  },
  (table) => [index("payments_proof_hash_idx").on(table.proofImageHash)]
);

export const orderInspections = mysqlTable("order_inspections", {
  id: int("id").primaryKey().autoincrement(),
  orderId: int("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  phase: mysqlEnum("phase", ["handover", "return"]).notNull(),
  batteryHealth: int("battery_health"),
  accessoriesJson: text("accessories_json").notNull(),
  physicalNotes: text("physical_notes"),
  photoUrlsJson: text("photo_urls_json").notNull(),
  sentToWhatsapp: boolean("sent_to_whatsapp").notNull().default(false),
  actorName: varchar("actor_name", { length: 120 }).notNull(),
  createdAt: datetime("created_at").notNull(),
});

export const orderAgreements = mysqlTable("order_agreements", {
  id: int("id").primaryKey().autoincrement(),
  orderId: int("order_id")
    .notNull()
    .unique()
    .references(() => orders.id, { onDelete: "cascade" }),
  documentNumber: varchar("document_number", { length: 64 }).notNull().unique(),
  signerName: varchar("signer_name", { length: 160 }).notNull(),
  signatureFileName: varchar("signature_file_name", { length: 255 }).notNull(),
  pdfFileName: varchar("pdf_file_name", { length: 255 }).notNull(),
  clausesSnapshot: longtext("clauses_snapshot").notNull(),
  verificationHash: varchar("verification_hash", { length: 64 }).notNull(),
  signerIp: varchar("signer_ip", { length: 64 }),
  signerUserAgent: varchar("signer_user_agent", { length: 255 }),
  signedAt: datetime("signed_at").notNull(),
  waSentAt: datetime("wa_sent_at"),
  waSendError: text("wa_send_error"),
  createdAt: datetime("created_at").notNull(),
});

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id],
  }),
  branch: one(branches, {
    fields: [orders.branchId],
    references: [branches.id],
  }),
  status: one(orderStatuses, {
    fields: [orders.statusId],
    references: [orderStatuses.id],
  }),
  promo: one(promos, {
    fields: [orders.promoId],
    references: [promos.id],
  }),
  rentalPurpose: one(rentalPurposes, {
    fields: [orders.rentalPurposeCode],
    references: [rentalPurposes.code],
  }),
  items: many(orderItems),
  histories: many(orderHistories),
  payments: many(payments),
  promoUsages: many(promoUsages),
  inspections: many(orderInspections),
  agreement: one(orderAgreements, {
    fields: [orders.id],
    references: [orderAgreements.orderId],
  }),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  unit: one(units, {
    fields: [orderItems.unitId],
    references: [units.id],
  }),
  pricingTier: one(unitPricingTiers, {
    fields: [orderItems.pricingTierId],
    references: [unitPricingTiers.id],
  }),
}));

export const orderHistoriesRelations = relations(orderHistories, ({ one }) => ({
  order: one(orders, {
    fields: [orderHistories.orderId],
    references: [orders.id],
  }),
}));

export const promoUsagesRelations = relations(promoUsages, ({ one }) => ({
  promo: one(promos, {
    fields: [promoUsages.promoId],
    references: [promos.id],
  }),
  customer: one(customers, {
    fields: [promoUsages.customerId],
    references: [customers.id],
  }),
  order: one(orders, {
    fields: [promoUsages.orderId],
    references: [orders.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, {
    fields: [payments.orderId],
    references: [orders.id],
  }),
  paymentMethod: one(paymentMethods, {
    fields: [payments.paymentMethodId],
    references: [paymentMethods.id],
  }),
}));

export const orderStatusesRelations = relations(orderStatuses, ({ many }) => ({
  orders: many(orders),
}));

export const paymentMethodsRelations = relations(
  paymentMethods,
  ({ many }) => ({
    payments: many(payments),
  })
);

export const orderInspectionsRelations = relations(
  orderInspections,
  ({ one }) => ({
    order: one(orders, {
      fields: [orderInspections.orderId],
      references: [orders.id],
    }),
  })
);

export const orderAgreementsRelations = relations(
  orderAgreements,
  ({ one }) => ({
    order: one(orders, {
      fields: [orderAgreements.orderId],
      references: [orders.id],
    }),
  })
);
