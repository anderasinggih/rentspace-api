CREATE TABLE `order_agreements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`order_id` int NOT NULL,
	`document_number` varchar(64) NOT NULL,
	`signer_name` varchar(160) NOT NULL,
	`signature_file_name` varchar(255) NOT NULL,
	`pdf_file_name` varchar(255) NOT NULL,
	`clauses_snapshot` longtext NOT NULL,
	`verification_hash` varchar(64) NOT NULL,
	`signer_ip` varchar(64),
	`signer_user_agent` varchar(255),
	`signed_at` datetime NOT NULL,
	`wa_sent_at` datetime,
	`wa_send_error` text,
	`created_at` datetime NOT NULL,
	CONSTRAINT `order_agreements_id` PRIMARY KEY(`id`),
	CONSTRAINT `order_agreements_order_id_unique` UNIQUE(`order_id`),
	CONSTRAINT `order_agreements_document_number_unique` UNIQUE(`document_number`)
);
--> statement-breakpoint
ALTER TABLE `order_agreements` ADD CONSTRAINT `order_agreements_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;