CREATE TABLE `admin_users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`username` varchar(64) NOT NULL,
	`display_name` varchar(120) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `admin_users_id` PRIMARY KEY(`id`),
	CONSTRAINT `admin_users_username_unique` UNIQUE(`username`)
);
--> statement-breakpoint
CREATE TABLE `app_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`setting_key` varchar(120) NOT NULL,
	`setting_group` varchar(60) NOT NULL,
	`label` varchar(160) NOT NULL,
	`value` text NOT NULL,
	`value_type` enum('string','number','boolean','json','secret') NOT NULL,
	`is_encrypted` boolean NOT NULL DEFAULT false,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `app_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `app_settings_setting_key_unique` UNIQUE(`setting_key`)
);
--> statement-breakpoint
CREATE TABLE `branch_locations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`branch_id` int NOT NULL,
	`address` text NOT NULL,
	`city` varchar(100) NOT NULL,
	`maps_url` text NOT NULL,
	`latitude` decimal(10,7),
	`longitude` decimal(10,7),
	`operating_hours_json` text NOT NULL,
	`pickup_notes` text NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `branch_locations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `branches` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(32) NOT NULL,
	`name` varchar(120) NOT NULL,
	`phone` varchar(24) NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `branches_id` PRIMARY KEY(`id`),
	CONSTRAINT `branches_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `unit_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(100) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL,
	CONSTRAINT `unit_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `unit_categories_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `unit_maintenances` (
	`id` int AUTO_INCREMENT NOT NULL,
	`unit_id` int NOT NULL,
	`title` varchar(160) NOT NULL,
	`notes` text,
	`start_at` datetime NOT NULL,
	`end_at` datetime NOT NULL,
	`is_resolved` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	CONSTRAINT `unit_maintenances_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `unit_models` (
	`id` int AUTO_INCREMENT NOT NULL,
	`category_id` int NOT NULL,
	`brand` varchar(80) NOT NULL,
	`name` varchar(140) NOT NULL,
	`storage_spec` varchar(40) NOT NULL,
	`color_default` varchar(60) NOT NULL,
	`photo_url` text,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `unit_models_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `unit_pricing_tiers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`unit_model_id` int NOT NULL,
	`branch_id` int,
	`label` varchar(80) NOT NULL,
	`duration_hours` int NOT NULL,
	`price` int NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL,
	CONSTRAINT `unit_pricing_tiers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `units` (
	`id` int AUTO_INCREMENT NOT NULL,
	`branch_id` int NOT NULL,
	`unit_model_id` int NOT NULL,
	`unit_code` varchar(64) NOT NULL,
	`imei` varchar(64),
	`serial_number` varchar(80),
	`color` varchar(60) NOT NULL,
	`battery_health` int,
	`condition_notes` text,
	`operational_status` enum('available','maintenance','retired') NOT NULL DEFAULT 'available',
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `units_id` PRIMARY KEY(`id`),
	CONSTRAINT `units_unit_code_unique` UNIQUE(`unit_code`),
	CONSTRAINT `units_imei_unique` UNIQUE(`imei`)
);
--> statement-breakpoint
CREATE TABLE `customers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`full_name_ktp` varchar(160) NOT NULL,
	`address` text NOT NULL,
	`email` varchar(160) NOT NULL,
	`phone` varchar(20) NOT NULL,
	`nik` varchar(32),
	`notes` text,
	`status` enum('active','vip','blacklisted') NOT NULL DEFAULT 'active',
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `customers_id` PRIMARY KEY(`id`),
	CONSTRAINT `customers_phone_unique` UNIQUE(`phone`)
);
--> statement-breakpoint
CREATE TABLE `promo_scopes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`promo_id` int NOT NULL,
	`branch_id` int,
	`unit_model_id` int,
	CONSTRAINT `promo_scopes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `promo_usages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`promo_id` int NOT NULL,
	`customer_id` int NOT NULL,
	`order_id` int NOT NULL,
	`discount_amount` int NOT NULL,
	`used_at` datetime NOT NULL,
	CONSTRAINT `promo_usages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `promos` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(64) NOT NULL,
	`name` varchar(140) NOT NULL,
	`discount_type` enum('percent','fixed') NOT NULL,
	`discount_value` int NOT NULL,
	`min_order_amount` int NOT NULL DEFAULT 0,
	`min_duration_hours` int NOT NULL DEFAULT 0,
	`max_discount_amount` int,
	`usage_limit` int,
	`usage_count` int NOT NULL DEFAULT 0,
	`starts_at` datetime NOT NULL,
	`ends_at` datetime NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `promos_id` PRIMARY KEY(`id`),
	CONSTRAINT `promos_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` int AUTO_INCREMENT NOT NULL,
	`order_id` int NOT NULL,
	`invoice_number` varchar(64) NOT NULL,
	`issued_at` datetime NOT NULL,
	`due_at` datetime NOT NULL,
	`sent_via_wa_at` datetime,
	`created_at` datetime NOT NULL,
	CONSTRAINT `invoices_id` PRIMARY KEY(`id`),
	CONSTRAINT `invoices_order_id_unique` UNIQUE(`order_id`),
	CONSTRAINT `invoices_invoice_number_unique` UNIQUE(`invoice_number`)
);
--> statement-breakpoint
CREATE TABLE `order_histories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`order_id` int NOT NULL,
	`actor_type` enum('admin','ai','system') NOT NULL,
	`actor_name` varchar(120) NOT NULL,
	`action` varchar(80) NOT NULL,
	`diff_json` text NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `order_histories_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`order_id` int NOT NULL,
	`unit_id` int NOT NULL,
	`pricing_tier_id` int,
	`unit_price` int NOT NULL,
	`quantity_hours` int NOT NULL,
	`subtotal` int NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `order_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `order_statuses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(40) NOT NULL,
	`label` varchar(80) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_final` boolean NOT NULL DEFAULT false,
	`blocks_schedule` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL,
	CONSTRAINT `order_statuses_id` PRIMARY KEY(`id`),
	CONSTRAINT `order_statuses_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`booking_code` varchar(40) NOT NULL,
	`customer_id` int NOT NULL,
	`branch_id` int NOT NULL,
	`status_id` int NOT NULL,
	`promo_id` int,
	`source` enum('whatsapp','admin') NOT NULL,
	`start_at` datetime NOT NULL,
	`end_at` datetime NOT NULL,
	`subtotal_amount` int NOT NULL,
	`discount_amount` int NOT NULL DEFAULT 0,
	`penalty_amount` int NOT NULL DEFAULT 0,
	`extra_fee_amount` int NOT NULL DEFAULT 0,
	`total_amount` int NOT NULL,
	`paid_amount` int NOT NULL DEFAULT 0,
	`notes` text,
	`handed_over_at` datetime,
	`returned_at` datetime,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `orders_booking_code_unique` UNIQUE(`booking_code`)
);
--> statement-breakpoint
CREATE TABLE `payment_methods` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(40) NOT NULL,
	`name` varchar(100) NOT NULL,
	`account_info` text NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`sort_order` int NOT NULL DEFAULT 0,
	CONSTRAINT `payment_methods_id` PRIMARY KEY(`id`),
	CONSTRAINT `payment_methods_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`order_id` int NOT NULL,
	`invoice_id` int,
	`payment_method_id` int NOT NULL,
	`payment_type` enum('dp','settlement','penalty','refund') NOT NULL,
	`amount` int NOT NULL,
	`reference_number` varchar(120),
	`notes` text,
	`paid_at` datetime NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `payments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `financial_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(48) NOT NULL,
	`name` varchar(120) NOT NULL,
	`direction` enum('income','expense') NOT NULL,
	`is_system` boolean NOT NULL DEFAULT false,
	`is_active` boolean NOT NULL DEFAULT true,
	CONSTRAINT `financial_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `financial_categories_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `financial_transactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`branch_id` int NOT NULL,
	`category_id` int NOT NULL,
	`order_id` int,
	`payment_id` int,
	`direction` enum('income','expense') NOT NULL,
	`amount` int NOT NULL,
	`description` text NOT NULL,
	`transaction_date` datetime NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `financial_transactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `ai_api_keys` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slot_order` int NOT NULL,
	`label` varchar(80) NOT NULL,
	`encrypted_key` text NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`cooldown_until` datetime,
	`last_error` text,
	`last_used_at` datetime,
	`success_count` int NOT NULL DEFAULT 0,
	`error_count` int NOT NULL DEFAULT 0,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `ai_api_keys_id` PRIMARY KEY(`id`),
	CONSTRAINT `ai_api_keys_slot_order_unique` UNIQUE(`slot_order`)
);
--> statement-breakpoint
CREATE TABLE `ai_knowledge_docs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(120) NOT NULL,
	`title` varchar(180) NOT NULL,
	`content_md` longtext NOT NULL,
	`version` int NOT NULL DEFAULT 1,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `ai_knowledge_docs_id` PRIMARY KEY(`id`),
	CONSTRAINT `ai_knowledge_docs_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `ai_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`conversation_id` int,
	`api_key_id` int,
	`model_name` varchar(120) NOT NULL,
	`prompt_tokens` int,
	`completion_tokens` int,
	`latency_ms` int NOT NULL,
	`status` enum('success','failover','failed') NOT NULL,
	`error_message` text,
	`created_at` datetime NOT NULL,
	CONSTRAINT `ai_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `wa_conversations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customer_id` int,
	`wa_jid` varchar(120) NOT NULL,
	`phone` varchar(24) NOT NULL,
	`display_name` varchar(160),
	`mode` enum('ai_auto','human_takeover') NOT NULL DEFAULT 'ai_auto',
	`human_takeover_until` datetime,
	`last_message_at` datetime NOT NULL,
	`unread_count` int NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `wa_conversations_id` PRIMARY KEY(`id`),
	CONSTRAINT `wa_conversations_wa_jid_unique` UNIQUE(`wa_jid`)
);
--> statement-breakpoint
CREATE TABLE `wa_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`conversation_id` int NOT NULL,
	`external_id` varchar(160),
	`direction` enum('inbound','outbound') NOT NULL,
	`sender_type` enum('customer','ai','admin','system') NOT NULL,
	`message_type` enum('text','image','document') NOT NULL DEFAULT 'text',
	`body` longtext NOT NULL,
	`media_url` text,
	`delivery_status` enum('queued','sent','delivered','failed') NOT NULL DEFAULT 'queued',
	`error_message` text,
	`created_at` datetime NOT NULL,
	CONSTRAINT `wa_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `wa_scheduled_reminders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`order_id` int NOT NULL,
	`conversation_id` int,
	`reminder_type` enum('pickup','return_soon','overdue','ai_followup') NOT NULL,
	`scheduled_for` datetime NOT NULL,
	`status` enum('pending','sent','failed','cancelled') NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`last_error` text,
	`sent_at` datetime,
	`created_at` datetime NOT NULL,
	CONSTRAINT `wa_scheduled_reminders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `branch_locations` ADD CONSTRAINT `branch_locations_branch_id_branches_id_fk` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unit_maintenances` ADD CONSTRAINT `unit_maintenances_unit_id_units_id_fk` FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unit_models` ADD CONSTRAINT `unit_models_category_id_unit_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `unit_categories`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unit_pricing_tiers` ADD CONSTRAINT `unit_pricing_tiers_unit_model_id_unit_models_id_fk` FOREIGN KEY (`unit_model_id`) REFERENCES `unit_models`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unit_pricing_tiers` ADD CONSTRAINT `unit_pricing_tiers_branch_id_branches_id_fk` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `units` ADD CONSTRAINT `units_branch_id_branches_id_fk` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `units` ADD CONSTRAINT `units_unit_model_id_unit_models_id_fk` FOREIGN KEY (`unit_model_id`) REFERENCES `unit_models`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promo_scopes` ADD CONSTRAINT `promo_scopes_promo_id_promos_id_fk` FOREIGN KEY (`promo_id`) REFERENCES `promos`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promo_scopes` ADD CONSTRAINT `promo_scopes_branch_id_branches_id_fk` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promo_scopes` ADD CONSTRAINT `promo_scopes_unit_model_id_unit_models_id_fk` FOREIGN KEY (`unit_model_id`) REFERENCES `unit_models`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promo_usages` ADD CONSTRAINT `promo_usages_promo_id_promos_id_fk` FOREIGN KEY (`promo_id`) REFERENCES `promos`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promo_usages` ADD CONSTRAINT `promo_usages_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_histories` ADD CONSTRAINT `order_histories_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_unit_id_units_id_fk` FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_pricing_tier_id_unit_pricing_tiers_id_fk` FOREIGN KEY (`pricing_tier_id`) REFERENCES `unit_pricing_tiers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_branch_id_branches_id_fk` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_status_id_order_statuses_id_fk` FOREIGN KEY (`status_id`) REFERENCES `order_statuses`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_promo_id_promos_id_fk` FOREIGN KEY (`promo_id`) REFERENCES `promos`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payments` ADD CONSTRAINT `payments_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payments` ADD CONSTRAINT `payments_invoice_id_invoices_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payments` ADD CONSTRAINT `payments_payment_method_id_payment_methods_id_fk` FOREIGN KEY (`payment_method_id`) REFERENCES `payment_methods`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `financial_transactions` ADD CONSTRAINT `financial_transactions_branch_id_branches_id_fk` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `financial_transactions` ADD CONSTRAINT `financial_transactions_category_id_financial_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `financial_categories`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `financial_transactions` ADD CONSTRAINT `financial_transactions_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `financial_transactions` ADD CONSTRAINT `financial_transactions_payment_id_payments_id_fk` FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_logs` ADD CONSTRAINT `ai_logs_conversation_id_wa_conversations_id_fk` FOREIGN KEY (`conversation_id`) REFERENCES `wa_conversations`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_logs` ADD CONSTRAINT `ai_logs_api_key_id_ai_api_keys_id_fk` FOREIGN KEY (`api_key_id`) REFERENCES `ai_api_keys`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wa_conversations` ADD CONSTRAINT `wa_conversations_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wa_messages` ADD CONSTRAINT `wa_messages_conversation_id_wa_conversations_id_fk` FOREIGN KEY (`conversation_id`) REFERENCES `wa_conversations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wa_scheduled_reminders` ADD CONSTRAINT `wa_scheduled_reminders_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wa_scheduled_reminders` ADD CONSTRAINT `wa_scheduled_reminders_conversation_id_wa_conversations_id_fk` FOREIGN KEY (`conversation_id`) REFERENCES `wa_conversations`(`id`) ON DELETE set null ON UPDATE no action;