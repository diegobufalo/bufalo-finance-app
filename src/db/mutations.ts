import { eq } from 'drizzle-orm';
import { format } from 'date-fns';
import type { CurrencyCode } from '@/lib/currency';
import { uuid } from '@/lib/uuid';
import { db } from './client';
import { accounts, categories, recurrenceRules, transactions } from './schema';

const now = () => new Date();

// ===== TRANSACTIONS =====
export type TransactionInput = {
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  accountId: string;
  transferAccountId?: string | null;
  categoryId?: string | null;
  amountMinor: number;
  currency: CurrencyCode;
  description?: string | null;
  occurredOn: string; // ISO yyyy-MM-dd
  status?: 'CONFIRMED' | 'PROJECTED';
};

export async function createTransaction(input: TransactionInput): Promise<string> {
  const id = uuid();
  await db.insert(transactions).values({
    id,
    type: input.type,
    accountId: input.accountId,
    transferAccountId: input.type === 'TRANSFER' ? input.transferAccountId ?? null : null,
    categoryId: input.type === 'TRANSFER' ? null : input.categoryId ?? null,
    amountMinor: input.amountMinor,
    currency: input.currency,
    description: input.description ?? null,
    occurredOn: input.occurredOn,
    status: input.status ?? 'CONFIRMED',
  });
  return id;
}

export async function updateTransaction(id: string, input: TransactionInput): Promise<void> {
  await db
    .update(transactions)
    .set({
      type: input.type,
      accountId: input.accountId,
      transferAccountId: input.type === 'TRANSFER' ? input.transferAccountId ?? null : null,
      categoryId: input.type === 'TRANSFER' ? null : input.categoryId ?? null,
      amountMinor: input.amountMinor,
      currency: input.currency,
      description: input.description ?? null,
      occurredOn: input.occurredOn,
      status: input.status ?? 'CONFIRMED',
      updatedAt: now(),
    })
    .where(eq(transactions.id, id));
}

export async function deleteTransaction(id: string): Promise<void> {
  await db
    .update(transactions)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(eq(transactions.id, id));
}

/** Confirma um lançamento previsto (boleto): PROJECTED -> CONFIRMED. */
export async function confirmTransaction(id: string): Promise<void> {
  await db
    .update(transactions)
    .set({ status: 'CONFIRMED', updatedAt: now() })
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

export async function createAccount(input: AccountInput): Promise<string> {
  const id = uuid();
  const isCredit = input.type === 'BANK_CREDIT';
  await db.insert(accounts).values({
    id,
    name: input.name,
    type: input.type,
    currency: input.currency,
    color: input.color ?? null,
    icon: input.icon ?? null,
    openingBalanceMinor: input.openingBalanceMinor ?? 0,
    creditLimitMinor: isCredit ? input.creditLimitMinor ?? null : null,
    closingDay: isCredit ? input.closingDay ?? null : null,
    dueDay: isCredit ? input.dueDay ?? null : null,
  });
  return id;
}

export async function updateAccount(id: string, input: AccountInput): Promise<void> {
  const isCredit = input.type === 'BANK_CREDIT';
  await db
    .update(accounts)
    .set({
      name: input.name,
      type: input.type,
      currency: input.currency,
      color: input.color ?? null,
      icon: input.icon ?? null,
      openingBalanceMinor: input.openingBalanceMinor ?? 0,
      creditLimitMinor: isCredit ? input.creditLimitMinor ?? null : null,
      closingDay: isCredit ? input.closingDay ?? null : null,
      dueDay: isCredit ? input.dueDay ?? null : null,
      updatedAt: now(),
    })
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
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  intervalCount: number;
  dayOfMonth?: number | null;
  dayOfWeek?: number | null;
  startDate: string; // ISO yyyy-MM-dd
  endDate?: string | null;
};

export async function createRecurrence(input: RecurrenceInput): Promise<string> {
  const id = uuid();
  await db.insert(recurrenceRules).values({
    id,
    type: input.type,
    accountId: input.accountId,
    categoryId: input.categoryId ?? null,
    description: input.description ?? null,
    amountMinor: input.amountMinor,
    currency: input.currency,
    frequency: input.frequency,
    intervalCount: input.intervalCount,
    dayOfMonth: input.dayOfMonth ?? null,
    dayOfWeek: input.dayOfWeek ?? null,
    startDate: input.startDate,
    endDate: input.endDate ?? null,
  });
  return id;
}

export async function updateRecurrence(id: string, input: RecurrenceInput): Promise<void> {
  await db
    .update(recurrenceRules)
    .set({
      type: input.type,
      accountId: input.accountId,
      categoryId: input.categoryId ?? null,
      description: input.description ?? null,
      amountMinor: input.amountMinor,
      currency: input.currency,
      frequency: input.frequency,
      intervalCount: input.intervalCount,
      dayOfMonth: input.dayOfMonth ?? null,
      dayOfWeek: input.dayOfWeek ?? null,
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      updatedAt: now(),
    })
    .where(eq(recurrenceRules.id, id));
}

export async function setRecurrenceActive(id: string, active: boolean): Promise<void> {
  await db
    .update(recurrenceRules)
    .set({ active, updatedAt: now() })
    .where(eq(recurrenceRules.id, id));
}

export async function deleteRecurrence(id: string): Promise<void> {
  await db
    .update(recurrenceRules)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(eq(recurrenceRules.id, id));
}

/** Insere transações geradas por uma recorrência (materialização). */
export async function insertGeneratedTransactions(
  rows: {
    recurrenceId: string;
    accountId: string;
    categoryId: string | null;
    type: 'INCOME' | 'EXPENSE';
    amountMinor: number;
    currency: string;
    description: string | null;
    occurredOn: string;
  }[],
): Promise<void> {
  if (rows.length === 0) return;
  await db.insert(transactions).values(
    rows.map((r) => ({
      id: uuid(),
      recurrenceId: r.recurrenceId,
      accountId: r.accountId,
      categoryId: r.categoryId,
      type: r.type,
      amountMinor: r.amountMinor,
      currency: r.currency,
      description: r.description,
      occurredOn: r.occurredOn,
      status: 'CONFIRMED' as const,
    })),
  );
}

/** Atualiza a data da última geração de uma recorrência. */
export async function markRecurrenceGenerated(id: string, lastGeneratedDate: string): Promise<void> {
  await db
    .update(recurrenceRules)
    .set({ lastGeneratedDate, updatedAt: now() })
    .where(eq(recurrenceRules.id, id));
}

/** Hoje em formato ISO yyyy-MM-dd (conveniência para os formulários/jobs). */
export const todayISO = (): string => format(now(), 'yyyy-MM-dd');
