CREATE TABLE `rental_purposes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(40) NOT NULL,
	`label` varchar(80) NOT NULL,
	`color_tone` varchar(24) NOT NULL DEFAULT 'zinc',
	`ai_hint` text,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `rental_purposes_id` PRIMARY KEY(`id`),
	CONSTRAINT `rental_purposes_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
ALTER TABLE `customers` ADD `primary_purpose_code` varchar(40);--> statement-breakpoint
ALTER TABLE `customers` ADD `preferred_communication_style` varchar(40);--> statement-breakpoint
ALTER TABLE `customers` ADD `preferred_model_hint` varchar(140);--> statement-breakpoint
ALTER TABLE `customers` ADD `personalization_summary` text;--> statement-breakpoint
ALTER TABLE `customers` ADD `marketing_angle` text;--> statement-breakpoint
ALTER TABLE `customers` ADD `last_personalized_at` datetime;--> statement-breakpoint
ALTER TABLE `orders` ADD `rental_purpose_code` varchar(40);--> statement-breakpoint
ALTER TABLE `orders` ADD `rental_purpose_detail` varchar(200);--> statement-breakpoint
ALTER TABLE `customers` ADD CONSTRAINT `customers_primary_purpose_code_rental_purposes_code_fk` FOREIGN KEY (`primary_purpose_code`) REFERENCES `rental_purposes`(`code`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_rental_purpose_code_rental_purposes_code_fk` FOREIGN KEY (`rental_purpose_code`) REFERENCES `rental_purposes`(`code`) ON DELETE set null ON UPDATE cascade;