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
  branchScope: mysqlEnum("branch_scope", ["all", "assigned"])
    .notNull()
    .default("all"),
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

export const adminUserBranches = mysqlTable(
  "admin_user_branches",
  {
    id: int("id").primaryKey().autoincrement(),
    userId: int("user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    branchId: int("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    createdAt: datetime("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("admin_user_branch_unique").on(table.userId, table.branchId),
    index("admin_user_branch_branch_idx").on(table.branchId),
  ]
);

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
    branchId: int("branch_id").references(() => branches.id, {
      onDelete: "set null",
    }),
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
    index("activity_logs_branch_created_idx").on(
      table.branchId,
      table.createdAt
    ),
  ]
);

export const employeeSchedules = mysqlTable(
  "employee_schedules",
  {
    id: int("id").primaryKey().autoincrement(),
    userId: int("user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    branchId: int("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    dayOfWeek: int("day_of_week").notNull(),
    startTime: varchar("start_time", { length: 5 }).notNull(),
    endTime: varchar("end_time", { length: 5 }).notNull(),
    isOff: boolean("is_off").notNull().default(false),
    toleranceMinutes: int("tolerance_minutes").notNull().default(15),
    updatedAt: datetime("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("employee_schedules_user_day_unique").on(
      table.userId,
      table.dayOfWeek
    ),
    index("employee_schedules_branch_idx").on(table.branchId),
  ]
);

export const employeeAttendances = mysqlTable(
  "employee_attendances",
  {
    id: int("id").primaryKey().autoincrement(),
    userId: int("user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    branchId: int("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    workDate: varchar("work_date", { length: 10 }).notNull(),
    scheduledStart: varchar("scheduled_start", { length: 5 }),
    scheduledEnd: varchar("scheduled_end", { length: 5 }),
    clockInAt: datetime("clock_in_at"),
    clockOutAt: datetime("clock_out_at"),
    status: mysqlEnum("status", [
      "on_time",
      "late",
      "off_schedule",
      "leave",
    ]).notNull(),
    lateMinutes: int("late_minutes").notNull().default(0),
    notes: text("notes"),
    createdAt: datetime("created_at").notNull(),
    updatedAt: datetime("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("employee_attendances_user_date_unique").on(
      table.userId,
      table.workDate
    ),
    index("employee_attendances_branch_date_idx").on(
      table.branchId,
      table.workDate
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
  assignedBranches: many(adminUserBranches),
  schedules: many(employeeSchedules),
  attendances: many(employeeAttendances),
  activityLogs: many(activityLogs),
}));

export const employeeSchedulesRelations = relations(
  employeeSchedules,
  ({ one }) => ({
    user: one(adminUsers, {
      fields: [employeeSchedules.userId],
      references: [adminUsers.id],
    }),
    branch: one(branches, {
      fields: [employeeSchedules.branchId],
      references: [branches.id],
    }),
  })
);

export const employeeAttendancesRelations = relations(
  employeeAttendances,
  ({ one }) => ({
    user: one(adminUsers, {
      fields: [employeeAttendances.userId],
      references: [adminUsers.id],
    }),
    branch: one(branches, {
      fields: [employeeAttendances.branchId],
      references: [branches.id],
    }),
  })
);

export const adminUserBranchesRelations = relations(
  adminUserBranches,
  ({ one }) => ({
    user: one(adminUsers, {
      fields: [adminUserBranches.userId],
      references: [adminUsers.id],
    }),
    branch: one(branches, {
      fields: [adminUserBranches.branchId],
      references: [branches.id],
    }),
  })
);

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  actorUser: one(adminUsers, {
    fields: [activityLogs.actorUserId],
    references: [adminUsers.id],
  }),
  branch: one(branches, {
    fields: [activityLogs.branchId],
    references: [branches.id],
  }),
}));
