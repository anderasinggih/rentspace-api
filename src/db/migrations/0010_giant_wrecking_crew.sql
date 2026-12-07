CREATE TABLE `role_permissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`role_id` int NOT NULL,
	`permission_key` varchar(80) NOT NULL,
	CONSTRAINT `role_permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `role_permission_unique` UNIQUE(`role_id`,`permission_key`)
);
--> statement-breakpoint
CREATE TABLE `roles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(48) NOT NULL,
	`name` varchar(100) NOT NULL,
	`description` text,
	`is_system` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `roles_id` PRIMARY KEY(`id`),
	CONSTRAINT `roles_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `crm_levels` (
	`id` int AUTO_INCREMENT NOT NULL,
	`level_number` int NOT NULL,
	`name` varchar(80) NOT NULL,
	`min_spent` int NOT NULL,
	`max_spent` int,
	`is_active` boolean NOT NULL DEFAULT true,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `crm_levels_id` PRIMARY KEY(`id`),
	CONSTRAINT `crm_levels_level_number_unique` UNIQUE(`level_number`)
);
--> statement-breakpoint
CREATE TABLE `crm_statuses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(40) NOT NULL,
	`label` varchar(80) NOT NULL,
	`color_tone` varchar(24) NOT NULL DEFAULT 'zinc',
	`blocks_booking` boolean NOT NULL DEFAULT false,
	`is_default` boolean NOT NULL DEFAULT false,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `crm_statuses_id` PRIMARY KEY(`id`),
	CONSTRAINT `crm_statuses_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
INSERT INTO `roles` (`code`, `name`, `description`, `is_system`, `created_at`, `updated_at`) VALUES
	('admin', 'Admin', 'Akses penuh seluruh modul, pengaturan sistem, dan manajemen role.', true, NOW(), NOW()),
	('staff', 'Staff Operasional', 'Operasional harian: transaksi, validasi bayar, serah terima, chat WA, dan CRM.', false, NOW(), NOW()),
	('readonly', 'Read-Only', 'Hanya melihat laporan, jadwal, chat, dan data tanpa izin ubah.', false, NOW(), NOW());
--> statement-breakpoint
INSERT INTO `crm_statuses` (`code`, `label`, `color_tone`, `blocks_booking`, `is_default`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES
	('new', 'Baru', 'blue', false, false, 1, true, NOW(), NOW()),
	('active', 'Aktif', 'zinc', false, true, 2, true, NOW(), NOW()),
	('repeat', 'Langganan', 'emerald', false, false, 3, true, NOW(), NOW()),
	('vip', 'VIP', 'amber', false, false, 4, true, NOW(), NOW()),
	('corporate', 'Korporat / Event', 'violet', false, false, 5, true, NOW(), NOW()),
	('watch', 'Perlu Pantau', 'amber', false, false, 6, true, NOW(), NOW()),
	('blacklisted', 'Blacklist', 'red', true, false, 7, true, NOW(), NOW());
--> statement-breakpoint
ALTER TABLE `customers` MODIFY COLUMN `status` varchar(40) NOT NULL DEFAULT 'active';--> statement-breakpoint
ALTER TABLE `admin_users` ADD `role_id` int;--> statement-breakpoint
UPDATE `admin_users` SET `role_id` = (SELECT `id` FROM `roles` WHERE `code` = 'admin' LIMIT 1) WHERE `role_id` IS NULL;--> statement-breakpoint
ALTER TABLE `admin_users` MODIFY COLUMN `role_id` int NOT NULL;--> statement-breakpoint
ALTER TABLE `admin_users` ADD `is_active` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `admin_users` ADD `theme_preference` enum('system','dark','light') DEFAULT 'system' NOT NULL;--> statement-breakpoint
ALTER TABLE `admin_users` ADD `default_dashboard_timeframe` enum('7d','30d','90d','mtd','1y') DEFAULT '30d' NOT NULL;--> statement-breakpoint
ALTER TABLE `admin_users` ADD `default_branch_id` int;--> statement-breakpoint
ALTER TABLE `admin_users` ADD `default_landing_path` varchar(40) DEFAULT '/dashboard' NOT NULL;--> statement-breakpoint
ALTER TABLE `admin_users` ADD `table_density` enum('comfortable','compact') DEFAULT 'comfortable' NOT NULL;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `admin_users` ADD CONSTRAINT `admin_users_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `admin_users` ADD CONSTRAINT `admin_users_default_branch_id_branches_id_fk` FOREIGN KEY (`default_branch_id`) REFERENCES `branches`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `customers` ADD CONSTRAINT `customers_status_crm_statuses_code_fk` FOREIGN KEY (`status`) REFERENCES `crm_statuses`(`code`) ON DELETE restrict ON UPDATE cascade;
