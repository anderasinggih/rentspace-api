CREATE TABLE `admin_user_branches` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`branch_id` int NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `admin_user_branches_id` PRIMARY KEY(`id`),
	CONSTRAINT `admin_user_branch_unique` UNIQUE(`user_id`,`branch_id`)
);
--> statement-breakpoint
ALTER TABLE `activity_logs` ADD `branch_id` int;--> statement-breakpoint
ALTER TABLE `admin_users` ADD `branch_scope` enum('all','assigned') DEFAULT 'all' NOT NULL;--> statement-breakpoint
ALTER TABLE `wa_conversations` ADD `branch_id` int;--> statement-breakpoint
ALTER TABLE `admin_user_branches` ADD CONSTRAINT `admin_user_branches_user_id_admin_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `admin_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `admin_user_branches` ADD CONSTRAINT `admin_user_branches_branch_id_branches_id_fk` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `admin_user_branch_branch_idx` ON `admin_user_branches` (`branch_id`);--> statement-breakpoint
ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_branch_id_branches_id_fk` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wa_conversations` ADD CONSTRAINT `wa_conversations_branch_id_branches_id_fk` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `activity_logs_branch_created_idx` ON `activity_logs` (`branch_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `wa_conversations_branch_idx` ON `wa_conversations` (`branch_id`);