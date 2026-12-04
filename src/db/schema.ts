import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/**
 * Schema local (SQLite/expo-sqlite) - espelha o domínio da API bufalo-finance-api.
 * Decisões herdadas do servidor:
 *  - Dinheiro em centavos (inteiro), nunca float: colunas `*_minor`.
 *  - PKs em texto (UUID), geradas no app.
 *  - Soft delete via `deleted_at` (epoch ms; null = ativo).
 *  - Multi-moeda: BRL / USD / EUR (ISO 4217, char(3)).
 * Diferença do servidor: app offline é single-user, então não há coluna `user_id`.
 * O `external_id` fica reservado para dedup quando o sync for implementado.
 */

// Colunas de auditoria comuns a todas as tabelas.
const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
};

// ===== ACCOUNTS (carteiras / bancos / cartões) =====
// Cartão de crédito = type 'BANK_CREDIT' (usa credit_limit / closing_day / due_day).
// Corretora = type 'INVESTMENT': dinheiro investido, fora do saldo disponível.
export const accounts = sqliteTable(
  'accounts',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    type: text('type', {
      enum: ['WALLET', 'BANK_CHECKING', 'BANK_CREDIT', 'INVESTMENT'],
    }).notNull(),
    currency: text('currency').notNull().default('BRL'),
    color: text('color'),
    icon: text('icon'),
    openingBalanceMinor: integer('opening_balance_minor').notNull().default(0),
    // Apenas para BANK_CREDIT:
    creditLimitMinor: integer('credit_limit_minor'),
    closingDay: integer('closing_day'),
    dueDay: integer('due_day'),
    // Conta sugerida para pagar a fatura; ao pagar, dá para escolher outra.
    paymentAccountId: text('payment_account_id'),
    // Primeira fatura ('yyyy-MM') acompanhada pelo app; as anteriores contam como quitadas.
    invoicesSince: text('invoices_since'),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
    ...timestamps,
  },
  (t) => [index('idx_accounts_active').on(t.deletedAt)],
);

// ===== CATEGORIES =====
// Hierárquicas via parent_id. `isDefault` marca as sementes do app.
export const categories = sqliteTable(
  'categories',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    kind: text('kind', { enum: ['INCOME', 'EXPENSE'] }).notNull(),
    parentId: text('parent_id'),
    color: text('color'),
    icon: text('icon'),
    isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
    ...timestamps,
  },
  (t) => [index('idx_categories_kind').on(t.kind, t.deletedAt)],
);

// ===== RECURRENCE RULES =====
export const recurrenceRules = sqliteTable(
  'recurrence_rules',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    categoryId: text('category_id'),
    type: text('type', { enum: ['INCOME', 'EXPENSE'] }).notNull(),
    description: text('description'),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').notNull().default('BRL'),
    frequency: text('frequency', {
      enum: ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'],
    }).notNull(),
    intervalCount: integer('interval_count').notNull().default(1),
    // Sem uso: as datas saem só de start_date + intervalo. Ficam até uma migração futura
    // removê-las, porque o usuário pode pular versões do app.
    dayOfMonth: integer('day_of_month'),
    dayOfWeek: integer('day_of_week'),
    startDate: text('start_date').notNull(), // ISO 'yyyy-MM-dd'
    endDate: text('end_date'),
    // Fim por número de vezes (null = sem limite por contagem).
    count: integer('count'),
    lastGeneratedDate: text('last_generated_date'),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    // Ligado: cada ocorrência já entra como confirmada no dia dela, sem "Pagar"/"Recebi".
    autoConfirm: integer('auto_confirm', { mode: 'boolean' }).notNull().default(false),
    // Patrimônio a que as ocorrências se referem.
    assetId: text('asset_id'),
    ...timestamps,
  },
  (t) => [index('idx_recurrence_active').on(t.active, t.deletedAt)],
);

// ===== TRANSACTIONS =====
// Boletos (água, luz, telefone...) são EXPENSE com status 'PROJECTED' até serem pagos;
// `occurredOn` carrega a data de vencimento e vira a data efetiva ao confirmar.
// Lançamento de recorrência: `recurrenceId` + `occurrenceDate` (a data prevista pela regra) e
// id derivado dos dois (ver domain/recurrence.ts). Uma ocorrência excluída com "só esta"
// continua gravada como excluída, para a regra não gerá-la de novo.
export const transactions = sqliteTable(
  'transactions',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    transferAccountId: text('transfer_account_id'), // destino, só p/ TRANSFER
    categoryId: text('category_id'),
    recurrenceId: text('recurrence_id'),
    occurrenceDate: text('occurrence_date'),
    type: text('type', { enum: ['INCOME', 'EXPENSE', 'TRANSFER'] }).notNull(),
    status: text('status', { enum: ['CONFIRMED', 'PROJECTED'] })
      .notNull()
      .default('CONFIRMED'),
    source: text('source', { enum: ['MANUAL', 'OPEN_FINANCE'] })
      .notNull()
      .default('MANUAL'),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').notNull().default('BRL'),
    description: text('description'),
    occurredOn: text('occurred_on').notNull(), // ISO 'yyyy-MM-dd'
    externalId: text('external_id'), // reservado p/ dedup no sync futuro
    // Fatura ('yyyy-MM') de uma compra no cartão ou de um pagamento de fatura.
    invoiceMonth: text('invoice_month'),
    // Patrimônio a que o lançamento se refere (ex.: seguro do carro).
    assetId: text('asset_id'),
    // Compra parcelada no cartão: as parcelas são lançamentos do mesmo grupo, numeradas de 1
    // até `installment_count`, cada uma numa fatura.
    installmentGroupId: text('installment_group_id'),
    installmentIndex: integer('installment_index'),
    installmentCount: integer('installment_count'),
    ...timestamps,
  },
  (t) => [
    index('idx_tx_date').on(t.occurredOn, t.deletedAt),
    index('idx_tx_account').on(t.accountId, t.deletedAt),
    uniqueIndex('uq_tx_occurrence').on(t.recurrenceId, t.occurrenceDate),
    index('idx_tx_installments').on(t.installmentGroupId),
  ],
);

// ===== TRANSACTION SPLITS =====
// Partes de um lançamento dividido em categorias; a soma bate com o total do lançamento,
// que fica com `category_id` nulo.
export const transactionSplits = sqliteTable(
  'transaction_splits',
  {
    id: text('id').primaryKey(),
    transactionId: text('transaction_id').notNull(),
    categoryId: text('category_id').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    ...timestamps,
  },
  (t) => [index('idx_splits_tx').on(t.transactionId, t.deletedAt)],
);

// ===== ASSETS (patrimônios: imóvel, veículo...) =====
// O valor não fica aqui: cada atualização manual é uma linha em `asset_valuations`, e o valor
// atual é a mais recente.
export const assets = sqliteTable(
  'assets',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    kind: text('kind', { enum: ['PROPERTY', 'VEHICLE', 'OTHER'] }).notNull(),
    currency: text('currency').notNull().default('BRL'),
    color: text('color'),
    icon: text('icon'),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
    ...timestamps,
  },
  (t) => [index('idx_assets_active').on(t.deletedAt)],
);

export const assetValuations = sqliteTable(
  'asset_valuations',
  {
    id: text('id').primaryKey(),
    assetId: text('asset_id').notNull(),
    valueMinor: integer('value_minor').notNull(),
    valuedOn: text('valued_on').notNull(), // ISO 'yyyy-MM-dd'
    ...timestamps,
  },
  (t) => [index('idx_valuations_asset').on(t.assetId, t.deletedAt)],
);

// ===== BUDGETS (orçamento mensal por categoria) =====
// Linha sem `month` vale todo mês a partir de `start_month`; com `month`, só naquele mês.
export const budgets = sqliteTable(
  'budgets',
  {
    id: text('id').primaryKey(),
    categoryId: text('category_id').notNull(),
    currency: text('currency').notNull().default('BRL'),
    amountMinor: integer('amount_minor').notNull(),
    month: text('month'),
    startMonth: text('start_month').notNull(),
    // Sobra ou estouro do mês passa para o seguinte.
    rollover: integer('rollover', { mode: 'boolean' }).notNull().default(false),
    ...timestamps,
  },
  (t) => [index('idx_budgets_category').on(t.categoryId, t.deletedAt)],
);

// ===== GOALS (metas de investimento, caixinhas e reserva de emergência) =====
export const goals = sqliteTable(
  'goals',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    kind: text('kind', { enum: ['INVESTMENT', 'SAVING', 'EMERGENCY'] }).notNull(),
    // Corretora da meta de investimento, ou conta onde fica a caixinha.
    accountId: text('account_id'),
    // De onde sai o aporte mensal planejado.
    sourceAccountId: text('source_account_id'),
    currency: text('currency').notNull().default('BRL'),
    monthlyContributionMinor: integer('monthly_contribution_minor'),
    targetMinor: integer('target_minor'),
    targetDate: text('target_date'),
    // Reserva de emergência: quantos meses de gasto o alvo cobre.
    emergencyMonths: integer('emergency_months'),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
    ...timestamps,
  },
  (t) => [index('idx_goals_active').on(t.deletedAt)],
);

// Dinheiro guardado ou retirado de uma caixinha (positivo guarda, negativo retira).
export const goalMovements = sqliteTable(
  'goal_movements',
  {
    id: text('id').primaryKey(),
    goalId: text('goal_id').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    occurredOn: text('occurred_on').notNull(),
    ...timestamps,
  },
  (t) => [index('idx_goal_movements').on(t.goalId, t.deletedAt)],
);

// ===== SETTINGS =====
// Uma linha só (id 'app').
export const settings = sqliteTable('settings', {
  id: text('id').primaryKey(),
  currency: text('currency').notNull().default('BRL'),
  // 'system' segue o idioma do aparelho.
  locale: text('locale').notNull().default('system'),
  theme: text('theme', { enum: ['system', 'light', 'dark'] })
    .notNull()
    .default('system'),
  onboardingDone: integer('onboarding_done', { mode: 'boolean' }).notNull().default(false),
  lastAccountId: text('last_account_id'),
  lastExpenseCategoryId: text('last_expense_category_id'),
  lastIncomeCategoryId: text('last_income_category_id'),
  lockEnabled: integer('lock_enabled', { mode: 'boolean' }).notNull().default(false),
  remindersEnabled: integer('reminders_enabled', { mode: 'boolean' }).notNull().default(false),
  // Troca os valores em dinheiro por pontos em todas as telas.
  hideAmounts: integer('hide_amounts', { mode: 'boolean' }).notNull().default(false),
  // Lançamentos previstos também contam como gasto no orçamento.
  budgetIncludesProjected: integer('budget_includes_projected', { mode: 'boolean' })
    .notNull()
    .default(false),
  // "Quanto posso gastar hoje" também desconta o que falta gastar das metas de gasto.
  spendableIncludesBudget: integer('spendable_includes_budget', { mode: 'boolean' })
    .notNull()
    .default(false),
  // Avisos de orçamento já mostrados, em JSON: lista de 'mês:categoria:nível'.
  budgetAlertsSent: text('budget_alerts_sent'),
  ...timestamps,
});

// Tipos inferidos para uso na aplicação.
export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type RecurrenceRule = typeof recurrenceRules.$inferSelect;
export type NewRecurrenceRule = typeof recurrenceRules.$inferInsert;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type TransactionSplit = typeof transactionSplits.$inferSelect;
export type Asset = typeof assets.$inferSelect;
export type AssetValuation = typeof assetValuations.$inferSelect;
export type Budget = typeof budgets.$inferSelect;
export type Goal = typeof goals.$inferSelect;
export type GoalMovement = typeof goalMovements.$inferSelect;
export type Settings = typeof settings.$inferSelect;
