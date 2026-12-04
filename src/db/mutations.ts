import { and, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import type { AssetKind } from '@/domain/assets';
import { type AccountType, assertTransferAllowed, defaultStatusFor } from '@/domain/balance';
import type { GoalKind } from '@/domain/goals';
import type { ImportItem } from '@/domain/ofx';
import type { CurrencyCode } from '@/domain/currency';
import { type ISODate, todayISO } from '@/domain/dates';
import { cardInstallmentPlan, invoiceMonthFor } from '@/domain/invoice';
import { type Frequency, occurrenceId, occurrenceIndex, splitRule } from '@/domain/recurrence';
import { type SplitPart, splitError } from '@/domain/splits';
import { uuid } from '@/lib/uuid';
import { db } from './client';
import { occurrenceDescription } from './recurrence';
import {
  accounts,
  assets,
  assetValuations,
  budgets,
  categories,
  goalMovements,
  goals,
  recurrenceRules,
  type Settings,
  settings,
  transactions,
  transactionSplits,
} from './schema';

/**
 * Toda escrita no banco passa por aqui: é o ponto onde a fila de sincronização vai entrar.
 * Toda alteração atualiza `updated_at`, inclusive a exclusão lógica.
 */

const now = () => new Date();
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// ===== TRANSACTIONS =====
export type TransactionInput = {
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  accountId: string;
  transferAccountId?: string | null;
  categoryId?: string | null;
  amountMinor: number;
  currency: CurrencyCode;
  description?: string | null;
  occurredOn: ISODate;
  /** Sem status, data até hoje vira CONFIRMED e data futura vira PROJECTED. */
  status?: 'CONFIRMED' | 'PROJECTED';
  /** Divisão em categorias (duas partes ou mais); a categoria do lançamento é ignorada. */
  splits?: SplitPart[] | null;
  /**
   * Fatura ('yyyy-MM') de um pagamento de cartão. Em compra no cartão, sem valor, sai da
   * data da compra e do dia de fechamento.
   */
  invoiceMonth?: string | null;
  /** Patrimônio a que o lançamento se refere. */
  assetId?: string | null;
};

function hasSplits(input: TransactionInput): boolean {
  return input.type !== 'TRANSFER' && !!input.splits && input.splits.length > 0;
}

/** Troca as partes de um lançamento pelas de `input` (as antigas ficam como excluídas). */
function writeSplits(t: Tx, transactionId: string, input: TransactionInput) {
  t.update(transactionSplits)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(
      and(eq(transactionSplits.transactionId, transactionId), isNull(transactionSplits.deletedAt)),
    )
    .run();
  if (!hasSplits(input)) return;
  for (const part of input.splits!) {
    t.insert(transactionSplits)
      .values({
        id: uuid(),
        transactionId,
        categoryId: part.categoryId!,
        amountMinor: part.amountMinor,
      })
      .run();
  }
}

function transactionFields(t: Tx, input: TransactionInput) {
  const isTransfer = input.type === 'TRANSFER';
  const ids = [input.accountId, input.transferAccountId ?? ''];
  const rows = t.select().from(accounts).where(inArray(accounts.id, ids)).all();
  const from = rows.find((a) => a.id === input.accountId);
  const to = rows.find((a) => a.id === input.transferAccountId);
  if (isTransfer) {
    if (!from || !to || from.id === to.id) throw new Error('Invalid transfer accounts');
    assertTransferAllowed(from, to);
  }
  if (hasSplits(input)) {
    const err = splitError(input.amountMinor, input.splits!);
    if (err) throw new Error(`Invalid split: ${err}`);
  }
  return {
    type: input.type,
    accountId: input.accountId,
    transferAccountId: isTransfer ? (input.transferAccountId ?? null) : null,
    categoryId: isTransfer || hasSplits(input) ? null : (input.categoryId ?? null),
    amountMinor: input.amountMinor,
    currency: input.currency,
    description: input.description ?? null,
    occurredOn: input.occurredOn,
    status: input.status ?? defaultStatusFor(input.occurredOn, todayISO()),
    invoiceMonth: invoiceMonthOf(input, from, isTransfer ? to : undefined),
    assetId: isTransfer ? null : (input.assetId ?? null),
  };
}

/** Fatura do lançamento: compra no cartão ou pagamento feito para um cartão. */
function invoiceMonthOf(
  input: TransactionInput,
  from: { type: string; closingDay: number | null } | undefined,
  to: { type: string } | undefined,
): string | null {
  if (to?.type === 'BANK_CREDIT') return input.invoiceMonth ?? null;
  if (from?.type === 'BANK_CREDIT')
    return input.invoiceMonth ?? invoiceMonthFor(input.occurredOn, from.closingDay);
  return null;
}

/** Lembra a última conta e categoria usadas, para pré-selecionar no próximo lançamento. */
function rememberSelection(t: Tx, input: TransactionInput) {
  const patch: Partial<Settings> = { lastAccountId: input.accountId, updatedAt: now() };
  if (!hasSplits(input)) {
    if (input.type === 'EXPENSE') patch.lastExpenseCategoryId = input.categoryId ?? null;
    if (input.type === 'INCOME') patch.lastIncomeCategoryId = input.categoryId ?? null;
  }
  t.update(settings).set(patch).where(eq(settings.id, SETTINGS_ID)).run();
}

export async function createTransaction(input: TransactionInput): Promise<string> {
  const id = uuid();
  db.transaction((t) => {
    t.insert(transactions)
      .values({ id, ...transactionFields(t, input) })
      .run();
    writeSplits(t, id, input);
    rememberSelection(t, input);
  });
  return id;
}

export async function updateTransaction(id: string, input: TransactionInput): Promise<void> {
  db.transaction((t) => {
    t.update(transactions)
      .set({ ...transactionFields(t, input), updatedAt: now() })
      .where(eq(transactions.id, id))
      .run();
    writeSplits(t, id, input);
  });
}

export async function deleteTransaction(id: string): Promise<void> {
  db.transaction((t) => {
    t.update(transactions)
      .set({ deletedAt: now(), updatedAt: now() })
      .where(eq(transactions.id, id))
      .run();
    t.update(transactionSplits)
      .set({ deletedAt: now(), updatedAt: now() })
      .where(and(eq(transactionSplits.transactionId, id), isNull(transactionSplits.deletedAt)))
      .run();
  });
}

/**
 * "Pagar" / "Recebi": PROJECTED vira CONFIRMED. Uma conta com vencimento futuro paga hoje
 * passa a ter a data de hoje, para entrar no saldo atual.
 */
export async function confirmTransaction(id: string): Promise<void> {
  const today = todayISO();
  const [row] = await db.select().from(transactions).where(eq(transactions.id, id));
  if (!row) return;
  await db
    .update(transactions)
    .set({
      status: 'CONFIRMED',
      occurredOn: row.occurredOn > today ? today : row.occurredOn,
      updatedAt: now(),
    })
    .where(eq(transactions.id, id));
}

/** Desfaz um "Pagar"/"Recebi": o lançamento volta a ser previsto e sai do saldo atual. */
export async function unconfirmTransaction(id: string): Promise<void> {
  await db
    .update(transactions)
    .set({ status: 'PROJECTED', updatedAt: now() })
    .where(eq(transactions.id, id));
}

/**
 * Grava lançamentos importados de um extrato. O que já foi importado (mesmo `externalId`)
 * é ignorado; o que casa com um previsto confirma esse previsto com a data e o valor do
 * extrato. Em cartão, `invoiceMonth` põe tudo na fatura do arquivo. Devolve quantos
 * lançamentos foram criados e quantos previstos foram confirmados.
 */
export function importStatement(
  accountId: string,
  currency: CurrencyCode,
  items: readonly ImportItem[],
  invoiceMonth: string | null,
): { created: number; confirmed: number } {
  let created = 0;
  let confirmed = 0;
  db.transaction((t) => {
    const existing = new Set(
      t
        .select({ id: transactions.externalId })
        .from(transactions)
        .where(and(eq(transactions.accountId, accountId), isNull(transactions.deletedAt)))
        .all()
        .map((r) => r.id),
    );
    for (const item of items) {
      if (existing.has(item.externalId)) continue;
      existing.add(item.externalId);
      if (item.projectedId) {
        t.update(transactions)
          .set({
            status: 'CONFIRMED',
            occurredOn: item.date,
            amountMinor: item.amountMinor,
            externalId: item.externalId,
            ...(invoiceMonth ? { invoiceMonth } : {}),
            updatedAt: now(),
          })
          .where(eq(transactions.id, item.projectedId))
          .run();
        confirmed++;
        continue;
      }
      t.insert(transactions)
        .values({
          id: uuid(),
          accountId,
          type: item.type,
          status: 'CONFIRMED',
          amountMinor: item.amountMinor,
          currency,
          description: item.description || null,
          occurredOn: item.date,
          categoryId: item.categoryId,
          assetId: item.assetId,
          externalId: item.externalId,
          invoiceMonth,
        })
        .run();
      created++;
    }
  });
  return { created, confirmed };
}

// ===== ACCOUNTS =====
export type AccountInput = {
  name: string;
  type: AccountType;
  currency: CurrencyCode;
  color?: string | null;
  icon?: string | null;
  openingBalanceMinor?: number;
  creditLimitMinor?: number | null;
  closingDay?: number | null;
  dueDay?: number | null;
  paymentAccountId?: string | null;
};

function accountFields(input: AccountInput) {
  const isCredit = input.type === 'BANK_CREDIT';
  return {
    name: input.name,
    type: input.type,
    currency: input.currency,
    color: input.color ?? null,
    icon: input.icon ?? null,
    openingBalanceMinor: input.openingBalanceMinor ?? 0,
    creditLimitMinor: isCredit ? (input.creditLimitMinor ?? null) : null,
    closingDay: isCredit ? (input.closingDay ?? null) : null,
    dueDay: isCredit ? (input.dueDay ?? null) : null,
    paymentAccountId: isCredit ? (input.paymentAccountId ?? null) : null,
  };
}

export async function createAccount(input: AccountInput): Promise<string> {
  const id = uuid();
  const invoicesSince =
    input.type === 'BANK_CREDIT' ? invoiceMonthFor(todayISO(), input.closingDay ?? null) : null;
  await db.insert(accounts).values({ id, ...accountFields(input), invoicesSince });
  return id;
}

export async function updateAccount(id: string, input: AccountInput): Promise<void> {
  await db
    .update(accounts)
    .set({ ...accountFields(input), updatedAt: now() })
    .where(eq(accounts.id, id));
  startInvoiceTracking();
}

export async function setAccountArchived(id: string, archived: boolean): Promise<void> {
  await db.update(accounts).set({ archived, updatedAt: now() }).where(eq(accounts.id, id));
}

// ===== CATEGORIES =====
export type CategoryInput = {
  name: string;
  kind: 'INCOME' | 'EXPENSE';
  color?: string | null;
  icon?: string | null;
};

export async function createCategory(input: CategoryInput): Promise<string> {
  const id = uuid();
  await db.insert(categories).values({
    id,
    name: input.name,
    kind: input.kind,
    color: input.color ?? null,
    icon: input.icon ?? null,
    isDefault: false,
  });
  return id;
}

export async function updateCategory(id: string, input: CategoryInput): Promise<void> {
  await db
    .update(categories)
    .set({
      name: input.name,
      kind: input.kind,
      color: input.color ?? null,
      icon: input.icon ?? null,
      updatedAt: now(),
    })
    .where(eq(categories.id, id));
}

/** Exclusão lógica: lançamentos antigos continuam apontando para a categoria. */
export async function deleteCategory(id: string): Promise<void> {
  await db
    .update(categories)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(eq(categories.id, id));
}

// ===== RECURRENCE RULES =====
export type RecurrenceInput = {
  type: 'INCOME' | 'EXPENSE';
  accountId: string;
  categoryId?: string | null;
  description?: string | null;
  amountMinor: number;
  currency: CurrencyCode;
  frequency: Frequency;
  intervalCount: number;
  startDate: ISODate;
  endDate?: ISODate | null;
  count?: number | null;
  autoConfirm?: boolean;
  assetId?: string | null;
};

function ruleFields(input: RecurrenceInput) {
  return {
    type: input.type,
    accountId: input.accountId,
    categoryId: input.categoryId ?? null,
    description: input.description ?? null,
    amountMinor: input.amountMinor,
    currency: input.currency,
    frequency: input.frequency,
    intervalCount: Math.max(1, input.intervalCount),
    startDate: input.startDate,
    endDate: input.endDate ?? null,
    count: input.count ?? null,
    autoConfirm: input.autoConfirm ?? false,
    assetId: input.assetId ?? null,
  };
}

export async function createRecurrence(input: RecurrenceInput): Promise<string> {
  const id = uuid();
  await db.insert(recurrenceRules).values({ id, ...ruleFields(input) });
  return id;
}

/**
 * Edita a regra inteira. Vale para as ocorrências ainda não gravadas; os lançamentos já
 * gravados ficam como estão e podem ser editados um a um. A exceção é ligar `autoConfirm`:
 * as ocorrências previstas com data até hoje passam a confirmadas.
 */
export async function updateRecurrence(id: string, input: RecurrenceInput): Promise<void> {
  const today = todayISO();
  db.transaction((t) => {
    t.update(recurrenceRules)
      .set({ ...ruleFields(input), updatedAt: now() })
      .where(eq(recurrenceRules.id, id))
      .run();
    if (input.autoConfirm) {
      t.update(transactions)
        .set({ status: 'CONFIRMED', updatedAt: now() })
        .where(
          and(
            eq(transactions.recurrenceId, id),
            eq(transactions.status, 'PROJECTED'),
            lte(transactions.occurredOn, today),
            isNull(transactions.deletedAt),
          ),
        )
        .run();
    }
  });
}

export async function setRecurrenceActive(id: string, active: boolean): Promise<void> {
  await db
    .update(recurrenceRules)
    .set({ active, updatedAt: now() })
    .where(eq(recurrenceRules.id, id));
}

/** Previstos ainda não confirmados de uma regra, a partir de uma data, viram excluídos. */
function dropPendingFrom(t: Tx, ruleId: string, from: ISODate | null) {
  const conds = [
    eq(transactions.recurrenceId, ruleId),
    eq(transactions.status, 'PROJECTED'),
    isNull(transactions.deletedAt),
  ];
  if (from) conds.push(gte(transactions.occurrenceDate, from));
  t.update(transactions)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(and(...conds))
    .run();
}

/** Exclui a regra e os previstos dela que ainda não foram confirmados; o histórico fica. */
export async function deleteRecurrence(id: string): Promise<void> {
  db.transaction((t) => {
    t.update(recurrenceRules)
      .set({ deletedAt: now(), updatedAt: now() })
      .where(eq(recurrenceRules.id, id))
      .run();
    dropPendingFrom(t, id, null);
  });
}

// ===== OCORRÊNCIAS DE RECORRÊNCIA =====
export type OccurrenceScope = 'one' | 'following';

function getRule(t: Tx, ruleId: string) {
  const rule = t.select().from(recurrenceRules).where(eq(recurrenceRules.id, ruleId)).get();
  if (!rule) throw new Error(`Recurrence rule not found: ${ruleId}`);
  return rule;
}

function getOccurrenceRow(t: Tx, ruleId: string, date: ISODate) {
  return t
    .select()
    .from(transactions)
    .where(and(eq(transactions.recurrenceId, ruleId), eq(transactions.occurrenceDate, date)))
    .get();
}

/**
 * Edita uma ocorrência de recorrência (`date` é a data prevista pela regra).
 * - 'one': grava aquela ocorrência como lançamento próprio, com os novos valores.
 * - 'following': encerra a regra na véspera e cria outra com os novos valores, que segue
 *   o mesmo calendário a partir da ocorrência. Os lançamentos já gravados dali em diante
 *   passam para a regra nova, e os ainda não confirmados recebem os novos valores.
 */
export async function editOccurrence(
  scope: OccurrenceScope,
  ruleId: string,
  date: ISODate,
  input: TransactionInput,
): Promise<void> {
  if (input.type === 'TRANSFER') throw new Error('Recurring transfers are not supported');
  db.transaction((t) => {
    const rule = getRule(t, ruleId);
    const fields = transactionFields(t, input);
    const existing = getOccurrenceRow(t, ruleId, date);

    if (scope === 'one') {
      if (existing) {
        t.update(transactions)
          .set({ ...fields, deletedAt: null, updatedAt: now() })
          .where(eq(transactions.id, existing.id))
          .run();
      } else {
        t.insert(transactions)
          .values({
            id: occurrenceId(ruleId, date),
            recurrenceId: ruleId,
            occurrenceDate: date,
            ...fields,
          })
          .run();
      }
      return;
    }

    const { endBefore, handledThrough } = splitRule(
      { ...rule, handledThrough: rule.lastGeneratedDate },
      date,
    );
    const values = {
      type: input.type as 'INCOME' | 'EXPENSE',
      accountId: input.accountId,
      categoryId: input.categoryId ?? null,
      description: input.description ?? null,
      amountMinor: input.amountMinor,
      currency: input.currency,
      assetId: input.assetId ?? null,
    };

    let targetId = ruleId;
    if (endBefore) {
      targetId = uuid();
      t.update(recurrenceRules)
        .set({ endDate: endBefore, updatedAt: now() })
        .where(eq(recurrenceRules.id, ruleId))
        .run();
      t.insert(recurrenceRules)
        .values({
          id: targetId,
          ...values,
          frequency: rule.frequency,
          intervalCount: rule.intervalCount,
          startDate: rule.startDate,
          endDate: rule.endDate,
          count: rule.count,
          active: rule.active,
          autoConfirm: rule.autoConfirm,
          lastGeneratedDate: handledThrough,
        })
        .run();
    } else {
      t.update(recurrenceRules)
        .set({ ...values, updatedAt: now() })
        .where(eq(recurrenceRules.id, ruleId))
        .run();
    }

    // Lançamentos já gravados desta ocorrência em diante passam para a regra nova.
    const moved = t
      .select()
      .from(transactions)
      .where(and(eq(transactions.recurrenceId, ruleId), gte(transactions.occurrenceDate, date)))
      .all();
    const newRule = { ...rule, id: targetId, description: values.description };
    for (const row of moved) {
      const isThis = row.occurrenceDate === date;
      const pending = row.status === 'PROJECTED' && row.deletedAt === null;
      const index = occurrenceIndex(newRule, row.occurrenceDate!) ?? 0;
      t.update(transactions)
        .set({
          recurrenceId: targetId,
          ...(isThis
            ? fields
            : pending
              ? { ...values, description: occurrenceDescription(newRule, index) }
              : {}),
          updatedAt: now(),
        })
        .where(eq(transactions.id, row.id))
        .run();
    }
  });
}

/**
 * Exclui uma ocorrência de recorrência.
 * - 'one': a ocorrência fica gravada como excluída, para a regra pulá-la.
 * - 'following': a regra termina na véspera (ou é excluída, se for a primeira ocorrência)
 *   e os previstos não confirmados a partir dali são excluídos.
 */
export async function deleteOccurrence(
  scope: OccurrenceScope,
  ruleId: string,
  date: ISODate,
): Promise<void> {
  db.transaction((t) => {
    const rule = getRule(t, ruleId);
    if (scope === 'one') {
      const existing = getOccurrenceRow(t, ruleId, date);
      if (existing) {
        t.update(transactions)
          .set({ deletedAt: now(), updatedAt: now() })
          .where(eq(transactions.id, existing.id))
          .run();
      } else {
        t.insert(transactions)
          .values({
            id: occurrenceId(ruleId, date),
            recurrenceId: ruleId,
            occurrenceDate: date,
            accountId: rule.accountId,
            categoryId: rule.categoryId,
            type: rule.type,
            status: 'PROJECTED',
            amountMinor: rule.amountMinor,
            currency: rule.currency,
            description: rule.description,
            occurredOn: date,
            deletedAt: now(),
          })
          .run();
      }
      return;
    }

    const { endBefore } = splitRule(rule, date);
    t.update(recurrenceRules)
      .set(
        endBefore
          ? { endDate: endBefore, updatedAt: now() }
          : { deletedAt: now(), updatedAt: now() },
      )
      .where(eq(recurrenceRules.id, ruleId))
      .run();
    dropPendingFrom(t, ruleId, date);
  });
}

/** "Pagar" / "Recebi" numa ocorrência que ainda não foi gravada (data futura). */
export async function confirmOccurrence(ruleId: string, date: ISODate): Promise<void> {
  const today = todayISO();
  db.transaction((t) => {
    const rule = getRule(t, ruleId);
    const existing = getOccurrenceRow(t, ruleId, date);
    const occurredOn = date > today ? today : date;
    if (existing) {
      t.update(transactions)
        .set({ status: 'CONFIRMED', occurredOn, deletedAt: null, updatedAt: now() })
        .where(eq(transactions.id, existing.id))
        .run();
      return;
    }
    const index = occurrenceIndex(rule, date) ?? 0;
    t.insert(transactions)
      .values({
        id: occurrenceId(ruleId, date),
        recurrenceId: ruleId,
        occurrenceDate: date,
        accountId: rule.accountId,
        categoryId: rule.categoryId,
        type: rule.type,
        status: 'CONFIRMED',
        amountMinor: rule.amountMinor,
        currency: rule.currency,
        description: occurrenceDescription(rule, index),
        occurredOn,
        assetId: rule.assetId,
      })
      .run();
  });
}

/**
 * Compra parcelada: uma regra mensal com fim por número de vezes. Quando o total não divide
 * exatamente, os centavos que sobram ficam na primeira parcela, gravada como ocorrência própria.
 */
export async function createInstallments(
  input: Omit<RecurrenceInput, 'frequency' | 'intervalCount' | 'endDate' | 'count'> & {
    installments: number;
    totalMinor: number;
  },
): Promise<string> {
  const per = Math.floor(input.totalMinor / input.installments);
  const first = input.totalMinor - per * (input.installments - 1);
  const ruleId = await createRecurrence({
    ...input,
    amountMinor: per,
    frequency: 'MONTHLY',
    intervalCount: 1,
    count: input.installments,
  });
  if (first !== per) {
    const [rule] = await db.select().from(recurrenceRules).where(eq(recurrenceRules.id, ruleId));
    await db.insert(transactions).values({
      id: occurrenceId(ruleId, input.startDate),
      recurrenceId: ruleId,
      occurrenceDate: input.startDate,
      accountId: input.accountId,
      categoryId: input.categoryId ?? null,
      type: input.type,
      assetId: input.assetId ?? null,
      status: defaultStatusFor(input.startDate, todayISO()),
      amountMinor: first,
      currency: input.currency,
      description: occurrenceDescription(rule, 0),
      occurredOn: input.startDate,
    });
  }
  return ruleId;
}

export type InstallmentScope = 'one' | 'following' | 'all';

/**
 * Compra parcelada no cartão: grava todas as parcelas já confirmadas, cada uma na sua fatura,
 * para o limite do cartão descontar a compra inteira desde o primeiro dia.
 */
export async function createCardInstallments(
  input: Omit<TransactionInput, 'type' | 'splits' | 'status' | 'invoiceMonth'> & {
    installments: number;
  },
): Promise<string> {
  const groupId = uuid();
  db.transaction((t) => {
    const [card] = t.select().from(accounts).where(eq(accounts.id, input.accountId)).all();
    if (!card || card.type !== 'BANK_CREDIT') throw new Error('Not a credit card');
    const plan = cardInstallmentPlan(
      input.occurredOn,
      input.amountMinor,
      input.installments,
      card.closingDay,
    );
    for (const p of plan) {
      t.insert(transactions)
        .values({
          id: uuid(),
          type: 'EXPENSE',
          status: 'CONFIRMED',
          accountId: input.accountId,
          categoryId: input.categoryId ?? null,
          amountMinor: p.amountMinor,
          currency: input.currency,
          description: input.description ?? null,
          occurredOn: p.occurredOn,
          invoiceMonth: p.invoiceMonth,
          assetId: input.assetId ?? null,
          installmentGroupId: groupId,
          installmentIndex: p.index,
          installmentCount: input.installments,
        })
        .run();
    }
    rememberSelection(t, { ...input, type: 'EXPENSE' });
  });
  return groupId;
}

/** Parcelas do grupo de `id` alcançadas pelo escopo, sem as excluídas. */
function installmentsInScope(t: Tx, id: string, scope: InstallmentScope) {
  const [row] = t.select().from(transactions).where(eq(transactions.id, id)).all();
  if (!row?.installmentGroupId || scope === 'one') return row ? [row] : [];
  return t
    .select()
    .from(transactions)
    .where(
      and(
        eq(transactions.installmentGroupId, row.installmentGroupId),
        isNull(transactions.deletedAt),
        scope === 'following'
          ? gte(transactions.installmentIndex, row.installmentIndex ?? 0)
          : undefined,
      ),
    )
    .all();
}

/**
 * Altera parcelas de uma compra no cartão. Conta, categoria, descrição e valor vão para todas
 * as parcelas do escopo; a data só muda na parcela editada.
 */
export async function editInstallments(
  scope: InstallmentScope,
  id: string,
  input: TransactionInput,
): Promise<void> {
  db.transaction((t) => {
    for (const row of installmentsInScope(t, id, scope)) {
      const own = row.id === id;
      t.update(transactions)
        .set({
          accountId: input.accountId,
          categoryId: input.categoryId ?? null,
          description: input.description ?? null,
          amountMinor: input.amountMinor,
          currency: input.currency,
          assetId: input.assetId ?? null,
          ...(own ? { occurredOn: input.occurredOn } : {}),
          updatedAt: now(),
        })
        .where(eq(transactions.id, row.id))
        .run();
    }
  });
}

export async function deleteInstallments(scope: InstallmentScope, id: string): Promise<void> {
  db.transaction((t) => {
    for (const row of installmentsInScope(t, id, scope)) {
      t.update(transactions)
        .set({ deletedAt: now(), updatedAt: now() })
        .where(eq(transactions.id, row.id))
        .run();
    }
  });
}

/**
 * Cartão sem fatura inicial (cadastrado antes do controle de faturas, ou que acabou de virar
 * cartão) passa a ser acompanhado a partir da fatura aberta hoje: as anteriores contam como
 * quitadas.
 */
export function startInvoiceTracking(today: ISODate = todayISO()): void {
  db.transaction((t) => {
    const cards = t
      .select()
      .from(accounts)
      .where(and(eq(accounts.type, 'BANK_CREDIT'), isNull(accounts.invoicesSince)))
      .all();
    for (const c of cards) {
      t.update(accounts)
        .set({ invoicesSince: invoiceMonthFor(today, c.closingDay), updatedAt: now() })
        .where(eq(accounts.id, c.id))
        .run();
    }
  });
}

export type InvoicePaymentInput = {
  cardId: string;
  month: string;
  fromAccountId: string;
  amountMinor: number;
  occurredOn: ISODate;
  description?: string | null;
};

/** Pagamento (total ou parcial) de uma fatura: transferência da conta escolhida para o cartão. */
export async function payInvoice(input: InvoicePaymentInput): Promise<string> {
  const [card] = await db.select().from(accounts).where(eq(accounts.id, input.cardId));
  if (!card) throw new Error('Card not found');
  return createTransaction({
    type: 'TRANSFER',
    accountId: input.fromAccountId,
    transferAccountId: input.cardId,
    amountMinor: input.amountMinor,
    currency: card.currency as CurrencyCode,
    description: input.description ?? null,
    occurredOn: input.occurredOn,
    invoiceMonth: input.month,
  });
}

// ===== ASSETS =====
export type AssetInput = {
  name: string;
  kind: AssetKind;
  currency: CurrencyCode;
  color?: string | null;
  icon?: string | null;
};

function assetFields(input: AssetInput) {
  return {
    name: input.name,
    kind: input.kind,
    currency: input.currency,
    color: input.color ?? null,
    icon: input.icon ?? null,
  };
}

/** Cria o patrimônio com o primeiro valor (se informado). */
export async function createAsset(
  input: AssetInput,
  initial?: { valueMinor: number; valuedOn: ISODate },
): Promise<string> {
  const id = uuid();
  db.transaction((t) => {
    t.insert(assets)
      .values({ id, ...assetFields(input) })
      .run();
    if (initial)
      t.insert(assetValuations)
        .values({ id: uuid(), assetId: id, ...initial })
        .run();
  });
  return id;
}

export async function updateAsset(id: string, input: AssetInput): Promise<void> {
  await db
    .update(assets)
    .set({ ...assetFields(input), updatedAt: now() })
    .where(eq(assets.id, id));
}

/** Vendido ou dado baixa: sai das listas e do patrimônio, com o histórico guardado. */
export async function setAssetArchived(id: string, archived: boolean): Promise<void> {
  await db.update(assets).set({ archived, updatedAt: now() }).where(eq(assets.id, id));
}

export async function addValuation(
  assetId: string,
  valueMinor: number,
  valuedOn: ISODate,
): Promise<string> {
  const id = uuid();
  await db.insert(assetValuations).values({ id, assetId, valueMinor, valuedOn });
  return id;
}

export async function deleteValuation(id: string): Promise<void> {
  await db
    .update(assetValuations)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(eq(assetValuations.id, id));
}

// ===== BUDGETS =====
export type BudgetInput = {
  categoryId: string;
  currency: CurrencyCode;
  amountMinor: number;
  /** Mês em que o orçamento foi definido ('yyyy-MM'). */
  month: string;
  /** 'always' = vale todo mês a partir de `month`; 'month' = só em `month`. */
  scope: 'always' | 'month';
  rollover?: boolean;
};

/** Define o orçamento da categoria: troca a linha existente do mesmo escopo, se houver. */
export async function saveBudget(input: BudgetInput): Promise<string> {
  const target = input.scope === 'month' ? input.month : null;
  let id = '';
  db.transaction((t) => {
    const [existing] = t
      .select()
      .from(budgets)
      .where(
        and(
          eq(budgets.categoryId, input.categoryId),
          eq(budgets.currency, input.currency),
          target ? eq(budgets.month, target) : isNull(budgets.month),
          isNull(budgets.deletedAt),
        ),
      )
      .all();
    const rollover = input.scope === 'always' ? (input.rollover ?? false) : false;
    if (existing) {
      id = existing.id;
      t.update(budgets)
        .set({ amountMinor: input.amountMinor, rollover, updatedAt: now() })
        .where(eq(budgets.id, existing.id))
        .run();
      return;
    }
    id = uuid();
    t.insert(budgets)
      .values({
        id,
        categoryId: input.categoryId,
        currency: input.currency,
        amountMinor: input.amountMinor,
        month: target,
        startMonth: input.month,
        rollover,
      })
      .run();
  });
  return id;
}

export async function deleteBudget(id: string): Promise<void> {
  await db.update(budgets).set({ deletedAt: now(), updatedAt: now() }).where(eq(budgets.id, id));
}

/** Guarda os avisos de orçamento já mostrados; só os do mês atual ficam. */
export async function markBudgetAlertsSent(keys: string[], month: string): Promise<void> {
  const [row] = await db.select().from(settings).where(eq(settings.id, SETTINGS_ID));
  const previous: string[] = row?.budgetAlertsSent ? JSON.parse(row.budgetAlertsSent) : [];
  const kept = [...previous, ...keys].filter((k) => k.startsWith(`${month}:`));
  await db
    .update(settings)
    .set({ budgetAlertsSent: JSON.stringify([...new Set(kept)]), updatedAt: now() })
    .where(eq(settings.id, SETTINGS_ID));
}

// ===== GOALS =====
export type GoalInput = {
  name: string;
  kind: GoalKind;
  accountId: string | null;
  sourceAccountId?: string | null;
  currency: CurrencyCode;
  monthlyContributionMinor?: number | null;
  targetMinor?: number | null;
  targetDate?: ISODate | null;
  emergencyMonths?: number | null;
};

function goalFields(input: GoalInput) {
  return {
    name: input.name,
    kind: input.kind,
    accountId: input.accountId,
    sourceAccountId: input.sourceAccountId ?? null,
    currency: input.currency,
    monthlyContributionMinor: input.monthlyContributionMinor || null,
    targetMinor: input.targetMinor || null,
    targetDate: input.targetDate ?? null,
    emergencyMonths: input.kind === 'EMERGENCY' ? (input.emergencyMonths ?? null) : null,
  };
}

export async function createGoal(input: GoalInput): Promise<string> {
  const id = uuid();
  await db.insert(goals).values({ id, ...goalFields(input) });
  return id;
}

export async function updateGoal(id: string, input: GoalInput): Promise<void> {
  await db
    .update(goals)
    .set({ ...goalFields(input), updatedAt: now() })
    .where(eq(goals.id, id));
}

export async function setGoalArchived(id: string, archived: boolean): Promise<void> {
  await db.update(goals).set({ archived, updatedAt: now() }).where(eq(goals.id, id));
}

export async function setGoalMonthly(id: string, monthlyContributionMinor: number): Promise<void> {
  await db
    .update(goals)
    .set({ monthlyContributionMinor: monthlyContributionMinor || null, updatedAt: now() })
    .where(eq(goals.id, id));
}

/** Guarda (positivo) ou retira (negativo) dinheiro de uma caixinha. */
export async function addGoalMovement(
  goalId: string,
  amountMinor: number,
  occurredOn: ISODate,
): Promise<string> {
  const id = uuid();
  await db.insert(goalMovements).values({ id, goalId, amountMinor, occurredOn });
  return id;
}

// ===== SETTINGS =====
export const SETTINGS_ID = 'app';

export type SettingsPatch = Partial<
  Pick<
    Settings,
    | 'currency'
    | 'locale'
    | 'theme'
    | 'onboardingDone'
    | 'lockEnabled'
    | 'remindersEnabled'
    | 'hideAmounts'
    | 'budgetIncludesProjected'
    | 'spendableIncludesBudget'
  >
>;

/**
 * Garante a linha de configurações. Numa instalação que já tem contas (vinda de uma versão
 * sem a tela de primeiro uso), o primeiro uso já conta como feito.
 */
export async function ensureSettings(): Promise<Settings> {
  const [row] = await db.select().from(settings).where(eq(settings.id, SETTINGS_ID));
  if (row) return row;
  const [existing] = await db.select({ id: accounts.id }).from(accounts).limit(1);
  await db.insert(settings).values({ id: SETTINGS_ID, onboardingDone: !!existing });
  const [created] = await db.select().from(settings).where(eq(settings.id, SETTINGS_ID));
  return created;
}

export async function updateSettings(patch: SettingsPatch): Promise<void> {
  await db
    .update(settings)
    .set({ ...patch, updatedAt: now() })
    .where(eq(settings.id, SETTINGS_ID));
}
