ALTER TABLE `wa_messages` MODIFY COLUMN `message_type` enum('text','image','video','audio','document') NOT NULL DEFAULT 'text';--> statement-breakpoint
ALTER TABLE `wa_messages` ADD `media_mime_type` varchar(120);--> statement-breakpoint
ALTER TABLE `wa_messages` ADD `media_file_name` varchar(255);