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

export const crmStatuses = mysqlTable("crm_statuses", {
  id: int("id").primaryKey().autoincrement(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  label: varchar("label", { length: 80 }).notNull(),
  colorTone: varchar("color_tone", { length: 24 }).notNull().default("zinc"),
  blocksBooking: boolean("blocks_booking").notNull().default(false),
  isDefault: boolean("is_default").notNull().default(false),
  sortOrder: int("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});

export const crmLevels = mysqlTable("crm_levels", {
  id: int("id").primaryKey().autoincrement(),
  levelNumber: int("level_number").notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  minSpent: int("min_spent").notNull(),
  maxSpent: int("max_spent"),
  isActive: boolean("is_active").notNull().default(true),
  updatedAt: datetime("updated_at").notNull(),
});

export const rentalPurposes = mysqlTable("rental_purposes", {
  id: int("id").primaryKey().autoincrement(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  label: varchar("label", { length: 80 }).notNull(),
  colorTone: varchar("color_tone", { length: 24 }).notNull().default("zinc"),
  aiHint: text("ai_hint"),
  sortOrder: int("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});

export const customers = mysqlTable("customers", {
  id: int("id").primaryKey().autoincrement(),
  fullNameKtp: varchar("full_name_ktp", { length: 160 }).notNull(),
  address: text("address").notNull(),
  email: varchar("email", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 20 }).notNull().unique(),
  notes: text("notes"),
  status: varchar("status", { length: 40 })
    .notNull()
    .default("active")
    .references(() => crmStatuses.code, {
      onUpdate: "cascade",
      onDelete: "restrict",
    }),
  primaryPurposeCode: varchar("primary_purpose_code", { length: 40 }).references(
    () => rentalPurposes.code,
    {
      onUpdate: "cascade",
      onDelete: "set null",
    }
  ),
  preferredCommunicationStyle: varchar("preferred_communication_style", {
    length: 40,
  }),
  preferredModelHint: varchar("preferred_model_hint", { length: 140 }),
  personalizationSummary: text("personalization_summary"),
  marketingAngle: text("marketing_angle"),
  lastPersonalizedAt: datetime("last_personalized_at"),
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

export const crmStatusesRelations = relations(crmStatuses, ({ many }) => ({
  customers: many(customers),
}));

export const rentalPurposesRelations = relations(
  rentalPurposes,
  ({ many }) => ({
    customers: many(customers),
  })
);

export const customersRelations = relations(customers, ({ one }) => ({
  crmStatus: one(crmStatuses, {
    fields: [customers.status],
    references: [crmStatuses.code],
  }),
  primaryPurpose: one(rentalPurposes, {
    fields: [customers.primaryPurposeCode],
    references: [rentalPurposes.code],
  }),
}));

export const promosRelations = relations(promos, ({ many }) => ({
  scopes: many(promoScopes),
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
