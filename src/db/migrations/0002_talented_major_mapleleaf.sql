CREATE TABLE `wa_conversation_labels` (
	`id` int AUTO_INCREMENT NOT NULL,
	`conversation_id` int NOT NULL,
	`label_id` int NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `wa_conversation_labels_id` PRIMARY KEY(`id`),
	CONSTRAINT `wa_conv_label_unique` UNIQUE(`conversation_id`,`label_id`)
);
--> statement-breakpoint
CREATE TABLE `wa_labels` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(64) NOT NULL,
	`slug` varchar(64) NOT NULL,
	`color_tone` varchar(24) NOT NULL DEFAULT 'zinc',
	`created_at` datetime NOT NULL,
	CONSTRAINT `wa_labels_id` PRIMARY KEY(`id`),
	CONSTRAINT `wa_labels_name_unique` UNIQUE(`name`),
	CONSTRAINT `wa_labels_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
ALTER TABLE `wa_conversations` ADD `is_pinned` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `wa_conversations` ADD `is_marked_unread` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `wa_conversations` ADD `admin_notes` text;--> statement-breakpoint
ALTER TABLE `wa_messages` ADD `reply_to_message_id` int;--> statement-breakpoint
ALTER TABLE `wa_messages` ADD `is_starred` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `wa_conversation_labels` ADD CONSTRAINT `wa_conversation_labels_conversation_id_wa_conversations_id_fk` FOREIGN KEY (`conversation_id`) REFERENCES `wa_conversations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wa_conversation_labels` ADD CONSTRAINT `wa_conversation_labels_label_id_wa_labels_id_fk` FOREIGN KEY (`label_id`) REFERENCES `wa_labels`(`id`) ON DELETE cascade ON UPDATE no action;