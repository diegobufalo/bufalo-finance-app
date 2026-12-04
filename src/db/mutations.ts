import { and, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import { assertTransferAllowed, defaultStatusFor } from '@/domain/balance';
import type { CurrencyCode } from '@/domain/currency';
import { type ISODate, todayISO } from '@/domain/dates';
import { type Frequency, occurrenceId, occurrenceIndex, splitRule } from '@/domain/recurrence';
import { uuid } from '@/lib/uuid';
import { db } from './client';
import { occurrenceDescription } from './recurrence';
import {
  accounts,
  categories,
  recurrenceRules,
  type Settings,
  settings,
  transactions,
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
};

function transactionFields(t: Tx, input: TransactionInput) {
  const isTransfer = input.type === 'TRANSFER';
  if (isTransfer) {
    const ids = [input.accountId, input.transferAccountId ?? ''];
    const rows = t.select().from(accounts).where(inArray(accounts.id, ids)).all();
    const from = rows.find((a) => a.id === input.accountId);
    const to = rows.find((a) => a.id === input.transferAccountId);
    if (!from || !to || from.id === to.id) throw new Error('Invalid transfer accounts');
    assertTransferAllowed(from, to);
  }
  return {
    type: input.type,
    accountId: input.accountId,
    transferAccountId: isTransfer ? (input.transferAccountId ?? null) : null,
    categoryId: isTransfer ? null : (input.categoryId ?? null),
    amountMinor: input.amountMinor,
    currency: input.currency,
    description: input.description ?? null,
    occurredOn: input.occurredOn,
    status: input.status ?? defaultStatusFor(input.occurredOn, todayISO()),
  };
}

/** Lembra a última conta e categoria usadas, para pré-selecionar no próximo lançamento. */
function rememberSelection(t: Tx, input: TransactionInput) {
  const patch: Partial<Settings> = { lastAccountId: input.accountId, updatedAt: now() };
  if (input.type === 'EXPENSE') patch.lastExpenseCategoryId = input.categoryId ?? null;
  if (input.type === 'INCOME') patch.lastIncomeCategoryId = input.categoryId ?? null;
  t.update(settings).set(patch).where(eq(settings.id, SETTINGS_ID)).run();
}

export async function createTransaction(input: TransactionInput): Promise<string> {
  const id = uuid();
  db.transaction((t) => {
    t.insert(transactions)
      .values({ id, ...transactionFields(t, input) })
      .run();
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
  });
}

export async function deleteTransaction(id: string): Promise<void> {
  await db
    .update(transactions)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(eq(transactions.id, id));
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

// ===== ACCOUNTS =====
export type AccountInput = {
  name: string;
  type: 'WALLET' | 'BANK_CHECKING' | 'BANK_CREDIT';
  currency: CurrencyCode;
  color?: string | null;
  icon?: string | null;
  openingBalanceMinor?: number;
  creditLimitMinor?: number | null;
  closingDay?: number | null;
  dueDay?: number | null;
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
  };
}

export async function createAccount(input: AccountInput): Promise<string> {
  const id = uuid();
  await db.insert(accounts).values({ id, ...accountFields(input) });
  return id;
}

export async function updateAccount(id: string, input: AccountInput): Promise<void> {
  await db
    .update(accounts)
    .set({ ...accountFields(input), updatedAt: now() })
    .where(eq(accounts.id, id));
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
      status: defaultStatusFor(input.startDate, todayISO()),
      amountMinor: first,
      currency: input.currency,
      description: occurrenceDescription(rule, 0),
      occurredOn: input.startDate,
    });
  }
  return ruleId;
}

// ===== SETTINGS =====
export const SETTINGS_ID = 'app';

export type SettingsPatch = Partial<
  Pick<
    Settings,
    'currency' | 'locale' | 'theme' | 'onboardingDone' | 'lockEnabled' | 'remindersEnabled'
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
