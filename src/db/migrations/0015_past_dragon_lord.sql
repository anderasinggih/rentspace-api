ALTER TABLE `wa_conversations` ADD `ai_memory_notes` text;--> statement-breakpoint
ALTER TABLE `wa_conversations` ADD `ai_memory_last_message_id` int;--> statement-breakpoint
ALTER TABLE `wa_conversations` ADD `ai_memory_updated_at` datetime;