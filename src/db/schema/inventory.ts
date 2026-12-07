import { relations } from "drizzle-orm";
import {
  boolean,
  datetime,
  decimal,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  varchar,
} from "drizzle-orm/mysql-core";

export const branches = mysqlTable("branches", {
  id: int("id").primaryKey().autoincrement(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  phone: varchar("phone", { length: 24 }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});

export const branchLocations = mysqlTable("branch_locations", {
  id: int("id").primaryKey().autoincrement(),
  branchId: int("branch_id")
    .notNull()
    .unique()
    .references(() => branches.id, { onDelete: "cascade" }),
  address: text("address").notNull(),
  city: varchar("city", { length: 100 }).notNull(),
  mapsUrl: text("maps_url").notNull(),
  latitude: decimal("latitude", { precision: 10, scale: 7 }),
  longitude: decimal("longitude", { precision: 10, scale: 7 }),
  operatingHoursJson: text("operating_hours_json").notNull(),
  pickupNotes: text("pickup_notes").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});

export const unitCategories = mysqlTable("unit_categories", {
  id: int("id").primaryKey().autoincrement(),
  name: varchar("name", { length: 100 }).notNull(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  sortOrder: int("sort_order").notNull().default(0),
  createdAt: datetime("created_at").notNull(),
});

export const unitModels = mysqlTable("unit_models", {
  id: int("id").primaryKey().autoincrement(),
  categoryId: int("category_id")
    .notNull()
    .references(() => unitCategories.id, { onDelete: "restrict" }),
  brand: varchar("brand", { length: 80 }).notNull(),
  name: varchar("name", { length: 140 }).notNull(),
  storageSpec: varchar("storage_spec", { length: 40 }).notNull(),
  colorDefault: varchar("color_default", { length: 60 }).notNull(),
  photoUrl: text("photo_url"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});

export const unitPricingTiers = mysqlTable("unit_pricing_tiers", {
  id: int("id").primaryKey().autoincrement(),
  unitModelId: int("unit_model_id")
    .notNull()
    .references(() => unitModels.id, { onDelete: "cascade" }),
  branchId: int("branch_id").references(() => branches.id, {
    onDelete: "cascade",
  }),
  label: varchar("label", { length: 80 }).notNull(),
  durationHours: int("duration_hours").notNull(),
  price: int("price").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: datetime("created_at").notNull(),
});

export const units = mysqlTable("units", {
  id: int("id").primaryKey().autoincrement(),
  branchId: int("branch_id")
    .notNull()
    .references(() => branches.id, { onDelete: "restrict" }),
  unitModelId: int("unit_model_id")
    .notNull()
    .references(() => unitModels.id, { onDelete: "restrict" }),
  unitCode: varchar("unit_code", { length: 64 }).notNull().unique(),
  imei: varchar("imei", { length: 64 }).unique(),
  serialNumber: varchar("serial_number", { length: 80 }),
  color: varchar("color", { length: 60 }).notNull(),
  batteryHealth: int("battery_health"),
  conditionNotes: text("condition_notes"),
  operationalStatus: mysqlEnum("operational_status", [
    "available",
    "maintenance",
    "retired",
  ])
    .notNull()
    .default("available"),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});

export const unitMaintenances = mysqlTable(
  "unit_maintenances",
  {
    id: int("id").primaryKey().autoincrement(),
    unitId: int("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 160 }).notNull(),
    notes: text("notes"),
    startAt: datetime("start_at").notNull(),
    endAt: datetime("end_at").notNull(),
    isResolved: boolean("is_resolved").notNull().default(false),
    createdAt: datetime("created_at").notNull(),
  },
  (table) => [
    index("unit_maint_unit_window_idx").on(
      table.unitId,
      table.isResolved,
      table.startAt,
      table.endAt
    ),
  ]
);

export const branchesRelations = relations(branches, ({ one, many }) => ({
  location: one(branchLocations),
  units: many(units),
  pricingTiers: many(unitPricingTiers),
}));

export const branchLocationsRelations = relations(
  branchLocations,
  ({ one }) => ({
    branch: one(branches, {
      fields: [branchLocations.branchId],
      references: [branches.id],
    }),
  })
);

export const unitCategoriesRelations = relations(
  unitCategories,
  ({ many }) => ({
    models: many(unitModels),
  })
);

export const unitModelsRelations = relations(unitModels, ({ one, many }) => ({
  category: one(unitCategories, {
    fields: [unitModels.categoryId],
    references: [unitCategories.id],
  }),
  pricingTiers: many(unitPricingTiers),
  units: many(units),
}));

export const unitPricingTiersRelations = relations(
  unitPricingTiers,
  ({ one }) => ({
    unitModel: one(unitModels, {
      fields: [unitPricingTiers.unitModelId],
      references: [unitModels.id],
    }),
    branch: one(branches, {
      fields: [unitPricingTiers.branchId],
      references: [branches.id],
    }),
  })
);

export const unitsRelations = relations(units, ({ one, many }) => ({
  branch: one(branches, {
    fields: [units.branchId],
    references: [branches.id],
  }),
  unitModel: one(unitModels, {
    fields: [units.unitModelId],
    references: [unitModels.id],
  }),
  maintenances: many(unitMaintenances),
}));

export const unitMaintenancesRelations = relations(
  unitMaintenances,
  ({ one }) => ({
    unit: one(units, {
      fields: [unitMaintenances.unitId],
      references: [units.id],
    }),
  })
);
