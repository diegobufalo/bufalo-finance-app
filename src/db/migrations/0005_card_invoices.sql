ALTER TABLE `accounts` ADD `payment_account_id` text;--> statement-breakpoint
ALTER TABLE `accounts` ADD `invoices_since` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `invoice_month` text;--> statement-breakpoint
-- O saldo inicial do cartão é o valor da fatura em aberto ao cadastrar, isto é, uma dívida.
UPDATE `accounts` SET `opening_balance_minor` = -`opening_balance_minor` WHERE `type` = 'BANK_CREDIT' AND `opening_balance_minor` > 0;
