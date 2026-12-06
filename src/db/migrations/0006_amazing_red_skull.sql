ALTER TABLE `payments` ADD `proof_image_hash` varchar(32);--> statement-breakpoint
ALTER TABLE `payments` ADD `fraud_risk_score` int;