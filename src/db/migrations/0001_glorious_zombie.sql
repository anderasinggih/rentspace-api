ALTER TABLE `orders` DROP FOREIGN KEY `orders_promo_id_promos_id_fk`;
--> statement-breakpoint
ALTER TABLE `promo_usages` DROP FOREIGN KEY `promo_usages_promo_id_promos_id_fk`;
--> statement-breakpoint
ALTER TABLE `promo_usages` ADD `promo_code_snapshot` varchar(64) NOT NULL;--> statement-breakpoint
ALTER TABLE `promo_usages` ADD `promo_name_snapshot` varchar(140) NOT NULL;--> statement-breakpoint
ALTER TABLE `promo_usages` ADD `discount_type_snapshot` enum('percent','fixed') NOT NULL;--> statement-breakpoint
ALTER TABLE `promo_usages` ADD `discount_value_snapshot` int NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_promo_id_promos_id_fk` FOREIGN KEY (`promo_id`) REFERENCES `promos`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promo_usages` ADD CONSTRAINT `promo_usages_promo_id_promos_id_fk` FOREIGN KEY (`promo_id`) REFERENCES `promos`(`id`) ON DELETE restrict ON UPDATE no action;