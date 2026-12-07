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
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { branches } from "./inventory";

export const roles = mysqlTable("roles", {
  id: int("id").primaryKey().autoincrement(),
  code: varchar("code", { length: 48 }).notNull().unique(),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  isSystem: boolean("is_system").notNull().default(false),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});

export const rolePermissions = mysqlTable(
  "role_permissions",
  {
    id: int("id").primaryKey().autoincrement(),
    roleId: int("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionKey: varchar("permission_key", { length: 80 }).notNull(),
  },
  (table) => [
    uniqueIndex("role_permission_unique").on(table.roleId, table.permissionKey),
  ]
);

export const adminUsers = mysqlTable("admin_users", {
  id: int("id").primaryKey().autoincrement(),
  username: varchar("username", { length: 64 }).notNull().unique(),
  displayName: varchar("display_name", { length: 120 }).notNull(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  roleId: int("role_id")
    .notNull()
    .references(() => roles.id, { onDelete: "restrict" }),
  isActive: boolean("is_active").notNull().default(true),
  chatFontSize: mysqlEnum("chat_font_size", ["xs", "sm", "md", "lg"])
    .notNull()
    .default("sm"),
  themePreference: mysqlEnum("theme_preference", ["system", "dark", "light"])
    .notNull()
    .default("system"),
  defaultDashboardTimeframe: mysqlEnum("default_dashboard_timeframe", [
    "7d",
    "30d",
    "90d",
    "mtd",
    "1y",
  ])
    .notNull()
    .default("30d"),
  defaultBranchId: int("default_branch_id").references(() => branches.id, {
    onDelete: "set null",
  }),
  defaultLandingPath: varchar("default_landing_path", { length: 40 })
    .notNull()
    .default("/dashboard"),
  tableDensity: mysqlEnum("table_density", ["comfortable", "compact"])
    .notNull()
    .default("comfortable"),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});

export const appSettings = mysqlTable("app_settings", {
  id: int("id").primaryKey().autoincrement(),
  settingKey: varchar("setting_key", { length: 120 }).notNull().unique(),
  settingGroup: varchar("setting_group", { length: 60 }).notNull(),
  label: varchar("label", { length: 160 }).notNull(),
  value: text("value").notNull(),
  valueType: mysqlEnum("value_type", [
    "string",
    "number",
    "boolean",
    "json",
    "secret",
  ]).notNull(),
  isEncrypted: boolean("is_encrypted").notNull().default(false),
  updatedAt: datetime("updated_at").notNull(),
});

export const activityLogs = mysqlTable(
  "activity_logs",
  {
    id: int("id").primaryKey().autoincrement(),
    actorType: mysqlEnum("actor_type", ["admin", "ai", "system"]).notNull(),
    actorUserId: int("actor_user_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    actorName: varchar("actor_name", { length: 120 }).notNull(),
    module: varchar("module", { length: 48 }).notNull(),
    action: varchar("action", { length: 80 }).notNull(),
    entityType: varchar("entity_type", { length: 60 }),
    entityId: varchar("entity_id", { length: 80 }),
    entityLabel: varchar("entity_label", { length: 180 }),
    entityHref: varchar("entity_href", { length: 240 }),
    summary: varchar("summary", { length: 255 }).notNull(),
    changesJson: longtext("changes_json"),
    createdAt: datetime("created_at").notNull(),
  },
  (table) => [
    index("activity_logs_created_idx").on(table.createdAt),
    index("activity_logs_module_created_idx").on(table.module, table.createdAt),
    index("activity_logs_actor_created_idx").on(
      table.actorType,
      table.createdAt
    ),
  ]
);

export const rolesRelations = relations(roles, ({ many }) => ({
  permissions: many(rolePermissions),
  users: many(adminUsers),
}));

export const rolePermissionsRelations = relations(
  rolePermissions,
  ({ one }) => ({
    role: one(roles, {
      fields: [rolePermissions.roleId],
      references: [roles.id],
    }),
  })
);

export const adminUsersRelations = relations(adminUsers, ({ one, many }) => ({
  role: one(roles, {
    fields: [adminUsers.roleId],
    references: [roles.id],
  }),
  defaultBranch: one(branches, {
    fields: [adminUsers.defaultBranchId],
    references: [branches.id],
  }),
  activityLogs: many(activityLogs),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  actorUser: one(adminUsers, {
    fields: [activityLogs.actorUserId],
    references: [adminUsers.id],
  }),
}));
