import { relations } from "drizzle-orm";
import {
  boolean,
  datetime,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  varchar,
} from "drizzle-orm/mysql-core";
import { branches, unitModels } from "./inventory";

export const customers = mysqlTable("customers", {
  id: int("id").primaryKey().autoincrement(),
  fullNameKtp: varchar("full_name_ktp", { length: 160 }).notNull(),
  address: text("address").notNull(),
  email: varchar("email", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 20 }).notNull().unique(),
  nik: varchar("nik", { length: 32 }),
  notes: text("notes"),
  status: mysqlEnum("status", ["active", "vip", "blacklisted"])
    .notNull()
    .default("active"),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});

export const promos = mysqlTable("promos", {
  id: int("id").primaryKey().autoincrement(),
  code: varchar("code", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 140 }).notNull(),
  discountType: mysqlEnum("discount_type", ["percent", "fixed"]).notNull(),
  discountValue: int("discount_value").notNull(),
  minOrderAmount: int("min_order_amount").notNull().default(0),
  minDurationHours: int("min_duration_hours").notNull().default(0),
  maxDiscountAmount: int("max_discount_amount"),
  usageLimit: int("usage_limit"),
  usageCount: int("usage_count").notNull().default(0),
  startsAt: datetime("starts_at").notNull(),
  endsAt: datetime("ends_at").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});

export const promoScopes = mysqlTable("promo_scopes", {
  id: int("id").primaryKey().autoincrement(),
  promoId: int("promo_id")
    .notNull()
    .references(() => promos.id, { onDelete: "cascade" }),
  branchId: int("branch_id").references(() => branches.id, {
    onDelete: "cascade",
  }),
  unitModelId: int("unit_model_id").references(() => unitModels.id, {
    onDelete: "cascade",
  }),
});

export const promoUsages = mysqlTable("promo_usages", {
  id: int("id").primaryKey().autoincrement(),
  promoId: int("promo_id")
    .notNull()
    .references(() => promos.id, { onDelete: "cascade" }),
  customerId: int("customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "cascade" }),
  orderId: int("order_id").notNull(),
  discountAmount: int("discount_amount").notNull(),
  usedAt: datetime("used_at").notNull(),
});

export const promosRelations = relations(promos, ({ many }) => ({
  scopes: many(promoScopes),
  usages: many(promoUsages),
}));

export const promoScopesRelations = relations(promoScopes, ({ one }) => ({
  promo: one(promos, {
    fields: [promoScopes.promoId],
    references: [promos.id],
  }),
  branch: one(branches, {
    fields: [promoScopes.branchId],
    references: [branches.id],
  }),
  unitModel: one(unitModels, {
    fields: [promoScopes.unitModelId],
    references: [unitModels.id],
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
}));
