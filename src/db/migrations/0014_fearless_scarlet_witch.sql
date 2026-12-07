ALTER TABLE `wa_messages` ADD CONSTRAINT `wa_messages_reply_to_message_id_wa_messages_id_fk` FOREIGN KEY (`reply_to_message_id`) REFERENCES `wa_messages`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `unit_maint_unit_window_idx` ON `unit_maintenances` (`unit_id`,`is_resolved`,`start_at`,`end_at`);--> statement-breakpoint
CREATE INDEX `orders_branch_schedule_idx` ON `orders` (`branch_id`,`start_at`,`end_at`);--> statement-breakpoint
CREATE INDEX `orders_status_start_idx` ON `orders` (`status_id`,`start_at`);--> statement-breakpoint
CREATE INDEX `orders_customer_created_idx` ON `orders` (`customer_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `payments_proof_hash_idx` ON `payments` (`proof_image_hash`);--> statement-breakpoint
CREATE INDEX `fin_tx_branch_date_idx` ON `financial_transactions` (`branch_id`,`transaction_date`);--> statement-breakpoint
CREATE INDEX `fin_tx_dir_date_idx` ON `financial_transactions` (`direction`,`transaction_date`);--> statement-breakpoint
CREATE INDEX `ai_logs_created_idx` ON `ai_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `wa_reminders_status_sched_idx` ON `wa_scheduled_reminders` (`status`,`scheduled_for`);