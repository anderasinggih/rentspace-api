import {
  boolean,
  datetime,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  varchar,
} from "drizzle-orm/mysql-core";

export const adminUsers = mysqlTable("admin_users", {
  id: int("id").primaryKey().autoincrement(),
  username: varchar("username", { length: 64 }).notNull().unique(),
  displayName: varchar("display_name", { length: 120 }).notNull(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  chatFontSize: mysqlEnum("chat_font_size", ["xs", "sm", "md", "lg"])
    .notNull()
    .default("sm"),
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
