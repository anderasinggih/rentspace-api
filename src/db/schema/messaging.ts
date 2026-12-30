import { relations } from "drizzle-orm";
import {
  AnyMySqlColumn,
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
import { customers } from "./crm";
import { branches } from "./inventory";
import { orders } from "./orders";

export const waConversations = mysqlTable(
  "wa_conversations",
  {
    id: int("id").primaryKey().autoincrement(),
    customerId: int("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    branchId: int("branch_id").references(() => branches.id, {
      onDelete: "set null",
    }),
    waJid: varchar("wa_jid", { length: 120 }).notNull().unique(),
    phone: varchar("phone", { length: 24 }).notNull(),
    displayName: varchar("display_name", { length: 160 }),
    avatarUrl: text("avatar_url"),
    mode: mysqlEnum("mode", ["ai_auto", "human_takeover"])
      .notNull()
      .default("ai_auto"),
    humanTakeoverUntil: datetime("human_takeover_until"),
    isPinned: boolean("is_pinned").notNull().default(false),
    isMarkedUnread: boolean("is_marked_unread").notNull().default(false),
    adminNotes: text("admin_notes"),
    aiMemoryNotes: text("ai_memory_notes"),
    aiMemoryLastMessageId: int("ai_memory_last_message_id"),
    aiMemoryUpdatedAt: datetime("ai_memory_updated_at"),
    lastMessageAt: datetime("last_message_at").notNull(),
    unreadCount: int("unread_count").notNull().default(0),
    createdAt: datetime("created_at").notNull(),
    updatedAt: datetime("updated_at").notNull(),
  },
  (table) => [
    index("wa_conversations_phone_idx").on(table.phone),
    index("wa_conversations_branch_idx").on(table.branchId),
  ]
);

export const waMessages = mysqlTable(
  "wa_messages",
  {
    id: int("id").primaryKey().autoincrement(),
    conversationId: int("conversation_id")
      .notNull()
      .references(() => waConversations.id, { onDelete: "cascade" }),
    externalId: varchar("external_id", { length: 160 }),
    replyToMessageId: int("reply_to_message_id").references(
      (): AnyMySqlColumn => waMessages.id,
      { onDelete: "set null" }
    ),
    direction: mysqlEnum("direction", ["inbound", "outbound"]).notNull(),
    senderType: mysqlEnum("sender_type", [
      "customer",
      "ai",
      "admin",
      "system",
    ]).notNull(),
    messageType: mysqlEnum("message_type", [
      "text",
      "image",
      "video",
      "audio",
      "document",
    ])
      .notNull()
      .default("text"),
    body: longtext("body").notNull(),
    mediaUrl: text("media_url"),
    mediaMimeType: varchar("media_mime_type", { length: 120 }),
    mediaFileName: varchar("media_file_name", { length: 255 }),
    isStarred: boolean("is_starred").notNull().default(false),
    deliveryStatus: mysqlEnum("delivery_status", [
      "queued",
      "sent",
      "delivered",
      "failed",
    ])
      .notNull()
      .default("queued"),
    errorMessage: text("error_message"),
    createdAt: datetime("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("wa_messages_conv_ext_unique").on(
      table.conversationId,
      table.externalId
    ),
    index("wa_messages_conv_created_idx").on(
      table.conversationId,
      table.createdAt
    ),
  ]
);

export const waLabels = mysqlTable("wa_labels", {
  id: int("id").primaryKey().autoincrement(),
  name: varchar("name", { length: 64 }).notNull().unique(),
  slug: varchar("slug", { length: 64 }).notNull().unique(),
  colorTone: varchar("color_tone", { length: 24 }).notNull().default("zinc"),
  createdAt: datetime("created_at").notNull(),
});

export const waQuickReplies = mysqlTable("wa_quick_replies", {
  id: int("id").primaryKey().autoincrement(),
  shortcut: varchar("shortcut", { length: 48 }).notNull().unique(),
  title: varchar("title", { length: 120 }).notNull(),
  content: text("content").notNull(),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});

export const waConversationLabels = mysqlTable(
  "wa_conversation_labels",
  {
    id: int("id").primaryKey().autoincrement(),
    conversationId: int("conversation_id")
      .notNull()
      .references(() => waConversations.id, { onDelete: "cascade" }),
    labelId: int("label_id")
      .notNull()
      .references(() => waLabels.id, { onDelete: "cascade" }),
    createdAt: datetime("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("wa_conv_label_unique").on(table.conversationId, table.labelId),
  ]
);

export const waScheduledReminders = mysqlTable(
  "wa_scheduled_reminders",
  {
    id: int("id").primaryKey().autoincrement(),
    orderId: int("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    conversationId: int("conversation_id").references(() => waConversations.id, {
      onDelete: "set null",
    }),
    reminderType: mysqlEnum("reminder_type", [
      "pickup",
      "return_soon",
      "overdue",
      "ai_followup",
    ]).notNull(),
    scheduledFor: datetime("scheduled_for").notNull(),
    status: mysqlEnum("status", ["pending", "sent", "failed", "cancelled"])
      .notNull()
      .default("pending"),
    attempts: int("attempts").notNull().default(0),
    lastError: text("last_error"),
    sentAt: datetime("sent_at"),
    createdAt: datetime("created_at").notNull(),
  },
  (table) => [
    index("wa_reminders_status_sched_idx").on(table.status, table.scheduledFor),
  ]
);

export const aiKnowledgeDocs = mysqlTable("ai_knowledge_docs", {
  id: int("id").primaryKey().autoincrement(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  title: varchar("title", { length: 180 }).notNull(),
  contentMd: longtext("content_md").notNull(),
  version: int("version").notNull().default(1),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});

export const aiApiKeys = mysqlTable("ai_api_keys", {
  id: int("id").primaryKey().autoincrement(),
  slotOrder: int("slot_order").notNull().unique(),
  label: varchar("label", { length: 80 }).notNull(),
  encryptedKey: text("encrypted_key").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  cooldownUntil: datetime("cooldown_until"),
  lastError: text("last_error"),
  lastUsedAt: datetime("last_used_at"),
  successCount: int("success_count").notNull().default(0),
  errorCount: int("error_count").notNull().default(0),
  updatedAt: datetime("updated_at").notNull(),
});

export const aiLogs = mysqlTable(
  "ai_logs",
  {
    id: int("id").primaryKey().autoincrement(),
    conversationId: int("conversation_id").references(() => waConversations.id, {
      onDelete: "set null",
    }),
    apiKeyId: int("api_key_id").references(() => aiApiKeys.id, {
      onDelete: "set null",
    }),
    modelName: varchar("model_name", { length: 120 }).notNull(),
    promptTokens: int("prompt_tokens"),
    completionTokens: int("completion_tokens"),
    latencyMs: int("latency_ms").notNull(),
    status: mysqlEnum("status", ["success", "failover", "failed"]).notNull(),
    errorMessage: text("error_message"),
    createdAt: datetime("created_at").notNull(),
  },
  (table) => [index("ai_logs_created_idx").on(table.createdAt)]
);

export const waConversationsRelations = relations(
  waConversations,
  ({ one, many }) => ({
    customer: one(customers, {
      fields: [waConversations.customerId],
      references: [customers.id],
    }),
    branch: one(branches, {
      fields: [waConversations.branchId],
      references: [branches.id],
    }),
    messages: many(waMessages),
    labels: many(waConversationLabels),
    reminders: many(waScheduledReminders),
    aiLogs: many(aiLogs),
  })
);

export const waLabelsRelations = relations(waLabels, ({ many }) => ({
  conversations: many(waConversationLabels),
}));

export const waConversationLabelsRelations = relations(
  waConversationLabels,
  ({ one }) => ({
    conversation: one(waConversations, {
      fields: [waConversationLabels.conversationId],
      references: [waConversations.id],
    }),
    label: one(waLabels, {
      fields: [waConversationLabels.labelId],
      references: [waLabels.id],
    }),
  })
);

export const waMessagesRelations = relations(waMessages, ({ one }) => ({
  conversation: one(waConversations, {
    fields: [waMessages.conversationId],
    references: [waConversations.id],
  }),
  replyToMessage: one(waMessages, {
    fields: [waMessages.replyToMessageId],
    references: [waMessages.id],
    relationName: "wa_message_replies",
  }),
}));

export const waScheduledRemindersRelations = relations(
  waScheduledReminders,
  ({ one }) => ({
    order: one(orders, {
      fields: [waScheduledReminders.orderId],
      references: [orders.id],
    }),
    conversation: one(waConversations, {
      fields: [waScheduledReminders.conversationId],
      references: [waConversations.id],
    }),
  })
);

export const aiApiKeysRelations = relations(aiApiKeys, ({ many }) => ({
  logs: many(aiLogs),
}));

export const aiLogsRelations = relations(aiLogs, ({ one }) => ({
  conversation: one(waConversations, {
    fields: [aiLogs.conversationId],
    references: [waConversations.id],
  }),
  apiKey: one(aiApiKeys, {
    fields: [aiLogs.apiKeyId],
    references: [aiApiKeys.id],
  }),
}));
