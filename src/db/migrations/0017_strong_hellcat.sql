CREATE TABLE `employee_attendances` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`branch_id` int NOT NULL,
	`work_date` varchar(10) NOT NULL,
	`scheduled_start` varchar(5),
	`scheduled_end` varchar(5),
	`clock_in_at` datetime,
	`clock_out_at` datetime,
	`status` enum('on_time','late','off_schedule','leave') NOT NULL,
	`late_minutes` int NOT NULL DEFAULT 0,
	`notes` text,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `employee_attendances_id` PRIMARY KEY(`id`),
	CONSTRAINT `employee_attendances_user_date_unique` UNIQUE(`user_id`,`work_date`)
);
--> statement-breakpoint
CREATE TABLE `employee_schedules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`branch_id` int NOT NULL,
	`day_of_week` int NOT NULL,
	`start_time` varchar(5) NOT NULL,
	`end_time` varchar(5) NOT NULL,
	`is_off` boolean NOT NULL DEFAULT false,
	`tolerance_minutes` int NOT NULL DEFAULT 15,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `employee_schedules_id` PRIMARY KEY(`id`),
	CONSTRAINT `employee_schedules_user_day_unique` UNIQUE(`user_id`,`day_of_week`)
);
--> statement-breakpoint
ALTER TABLE `employee_attendances` ADD CONSTRAINT `employee_attendances_user_id_admin_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `admin_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `employee_attendances` ADD CONSTRAINT `employee_attendances_branch_id_branches_id_fk` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `employee_schedules` ADD CONSTRAINT `employee_schedules_user_id_admin_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `admin_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `employee_schedules` ADD CONSTRAINT `employee_schedules_branch_id_branches_id_fk` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `employee_attendances_branch_date_idx` ON `employee_attendances` (`branch_id`,`work_date`);--> statement-breakpoint
CREATE INDEX `employee_schedules_branch_idx` ON `employee_schedules` (`branch_id`);