CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`currency` text DEFAULT 'BRL' NOT NULL,
	`color` text,
	`icon` text,
	`opening_balance_minor` integer DEFAULT 0 NOT NULL,
	`credit_limit_minor` integer,
	`closing_day` integer,
	`due_day` integer,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `idx_accounts_active` ON `accounts` (`deleted_at`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`parent_id` text,
	`color` text,
	`icon` text,
	`is_default` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `idx_categories_kind` ON `categories` (`kind`,`deleted_at`);--> statement-breakpoint
CREATE TABLE `recurrence_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`category_id` text,
	`type` text NOT NULL,
	`description` text,
	`amount_minor` integer NOT NULL,
	`currency` text DEFAULT 'BRL' NOT NULL,
	`frequency` text NOT NULL,
	`interval_count` integer DEFAULT 1 NOT NULL,
	`day_of_month` integer,
	`day_of_week` integer,
	`start_date` text NOT NULL,
	`end_date` text,
	`last_generated_date` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `idx_recurrence_active` ON `recurrence_rules` (`active`,`deleted_at`);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`transfer_account_id` text,
	`category_id` text,
	`recurrence_id` text,
	`type` text NOT NULL,
	`status` text DEFAULT 'CONFIRMED' NOT NULL,
	`source` text DEFAULT 'MANUAL' NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency` text DEFAULT 'BRL' NOT NULL,
	`description` text,
	`occurred_on` text NOT NULL,
	`external_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `idx_tx_date` ON `transactions` (`occurred_on`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `idx_tx_account` ON `transactions` (`account_id`,`deleted_at`);