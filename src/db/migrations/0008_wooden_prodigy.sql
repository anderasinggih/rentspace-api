CREATE TABLE `wa_quick_replies` (
	`id` int AUTO_INCREMENT NOT NULL,
	`shortcut` varchar(48) NOT NULL,
	`title` varchar(120) NOT NULL,
	`content` text NOT NULL,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `wa_quick_replies_id` PRIMARY KEY(`id`),
	CONSTRAINT `wa_quick_replies_shortcut_unique` UNIQUE(`shortcut`)
);
