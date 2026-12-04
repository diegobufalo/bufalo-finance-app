ALTER TABLE `transactions` ADD `installment_group_id` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `installment_index` integer;--> statement-breakpoint
ALTER TABLE `transactions` ADD `installment_count` integer;--> statement-breakpoint
CREATE INDEX `idx_tx_installments` ON `transactions` (`installment_group_id`);