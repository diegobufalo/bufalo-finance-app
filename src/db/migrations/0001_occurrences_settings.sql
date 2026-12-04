CREATE TABLE `settings` (
	`id` text PRIMARY KEY NOT NULL,
	`currency` text DEFAULT 'BRL' NOT NULL,
	`locale` text DEFAULT 'system' NOT NULL,
	`theme` text DEFAULT 'system' NOT NULL,
	`onboarding_done` integer DEFAULT false NOT NULL,
	`last_account_id` text,
	`last_expense_category_id` text,
	`last_income_category_id` text,
	`lock_enabled` integer DEFAULT false NOT NULL,
	`reminders_enabled` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
ALTER TABLE `recurrence_rules` ADD `count` integer;--> statement-breakpoint
ALTER TABLE `transactions` ADD `occurrence_date` text;--> statement-breakpoint
UPDATE `transactions` SET `occurrence_date` = `occurred_on` WHERE `recurrence_id` IS NOT NULL;--> statement-breakpoint
UPDATE `transactions` SET `occurrence_date` = NULL, `deleted_at` = COALESCE(`deleted_at`, unixepoch() * 1000), `updated_at` = unixepoch() * 1000 WHERE `recurrence_id` IS NOT NULL AND rowid NOT IN (SELECT MIN(rowid) FROM `transactions` WHERE `recurrence_id` IS NOT NULL GROUP BY `recurrence_id`, `occurred_on`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_tx_occurrence` ON `transactions` (`recurrence_id`,`occurrence_date`);