CREATE TABLE `budgets` (
	`id` text PRIMARY KEY NOT NULL,
	`category_id` text NOT NULL,
	`currency` text DEFAULT 'BRL' NOT NULL,
	`amount_minor` integer NOT NULL,
	`month` text,
	`start_month` text NOT NULL,
	`rollover` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `idx_budgets_category` ON `budgets` (`category_id`,`deleted_at`);--> statement-breakpoint
ALTER TABLE `settings` ADD `budget_includes_projected` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `budget_alerts_sent` text;