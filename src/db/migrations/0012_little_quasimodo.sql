CREATE TABLE `activity_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`actor_type` enum('admin','ai','system') NOT NULL,
	`actor_user_id` int,
	`actor_name` varchar(120) NOT NULL,
	`module` varchar(48) NOT NULL,
	`action` varchar(80) NOT NULL,
	`entity_type` varchar(60),
	`entity_id` varchar(80),
	`entity_label` varchar(180),
	`entity_href` varchar(240),
	`summary` varchar(255) NOT NULL,
	`changes_json` longtext,
	`created_at` datetime NOT NULL,
	CONSTRAINT `activity_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `wa_messages` ADD CONSTRAINT `wa_messages_conv_ext_unique` UNIQUE(`conversation_id`,`external_id`);--> statement-breakpoint
ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_actor_user_id_admin_users_id_fk` FOREIGN KEY (`actor_user_id`) REFERENCES `admin_users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `activity_logs_created_idx` ON `activity_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `activity_logs_module_created_idx` ON `activity_logs` (`module`,`created_at`);--> statement-breakpoint
CREATE INDEX `activity_logs_actor_created_idx` ON `activity_logs` (`actor_type`,`created_at`);--> statement-breakpoint
CREATE INDEX `wa_conversations_phone_idx` ON `wa_conversations` (`phone`);--> statement-breakpoint
CREATE INDEX `wa_messages_conv_created_idx` ON `wa_messages` (`conversation_id`,`created_at`);