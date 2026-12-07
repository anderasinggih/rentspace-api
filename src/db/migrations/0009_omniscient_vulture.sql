CREATE TABLE `order_inspections` (
	`id` int AUTO_INCREMENT NOT NULL,
	`order_id` int NOT NULL,
	`phase` enum('handover','return') NOT NULL,
	`battery_health` int,
	`accessories_json` text NOT NULL,
	`physical_notes` text,
	`photo_urls_json` text NOT NULL,
	`sent_to_whatsapp` boolean NOT NULL DEFAULT false,
	`actor_name` varchar(120) NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `order_inspections_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `order_inspections` ADD CONSTRAINT `order_inspections_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;