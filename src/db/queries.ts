import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { useMemo } from 'react';
import { computeBalances } from '@/lib/balance';
import { db } from './client';
import { accounts, categories, recurrenceRules, transactions } from './schema';

/** Categorias ativas, opcionalmente filtradas por tipo. */
export function useCategories(kind?: 'INCOME' | 'EXPENSE') {
  return useLiveQuery(
    db
      .select()
      .from(categories)
      .where(
        kind
          ? and(isNull(categories.deletedAt), eq(categories.kind, kind))
          : isNull(categories.deletedAt),
      )
      .orderBy(categories.name),
  );
}

/** Contas/cartões ativos (não arquivados, não deletados). */
export function useAccounts() {
  return useLiveQuery(
    db
      .select()
      .from(accounts)
      .where(and(isNull(accounts.deletedAt), eq(accounts.archived, false)))
      .orderBy(accounts.name),
  );
}

/** Razão confirmado (base para calcular saldos das contas). */
export function useConfirmedLedger() {
  return useLiveQuery(
    db
      .select({
        accountId: transactions.accountId,
        transferAccountId: transactions.transferAccountId,
        type: transactions.type,
        amountMinor: transactions.amountMinor,
      })
      .from(transactions)
      .where(and(isNull(transactions.deletedAt), eq(transactions.status, 'CONFIRMED'))),
  );
}

/** Contas ativas já com o saldo real calculado (saldo inicial + movimentações). */
export function useAccountsWithBalance() {
  const { data: accs } = useAccounts();
  const { data: ledger } = useConfirmedLedger();
  return useMemo(() => {
    const bal = computeBalances(accs ?? [], ledger ?? []);
    return (accs ?? []).map((a) => ({ ...a, balanceMinor: bal.get(a.id) ?? a.openingBalanceMinor }));
  }, [accs, ledger]);
}

/** Lançamentos previstos (boletos) ordenados por vencimento, com conta e categoria. */
export function useProjectedTransactions() {
  return useLiveQuery(
    db
      .select({
        id: transactions.id,
        accountId: transactions.accountId,
        type: transactions.type,
        amountMinor: transactions.amountMinor,
        currency: transactions.currency,
        description: transactions.description,
        occurredOn: transactions.occurredOn,
        categoryName: categories.name,
        categoryColor: categories.color,
        categoryIcon: categories.icon,
      })
      .from(transactions)
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .where(and(isNull(transactions.deletedAt), eq(transactions.status, 'PROJECTED')))
      .orderBy(asc(transactions.occurredOn)),
  );
}

/** Regras de recorrência ativas, com conta e categoria. */
export function useRecurrences() {
  return useLiveQuery(
    db
      .select({
        id: recurrenceRules.id,
        type: recurrenceRules.type,
        description: recurrenceRules.description,
        amountMinor: recurrenceRules.amountMinor,
        currency: recurrenceRules.currency,
        frequency: recurrenceRules.frequency,
        intervalCount: recurrenceRules.intervalCount,
        active: recurrenceRules.active,
        accountName: accounts.name,
        categoryName: categories.name,
        categoryColor: categories.color,
        categoryIcon: categories.icon,
      })
      .from(recurrenceRules)
      .leftJoin(accounts, eq(recurrenceRules.accountId, accounts.id))
      .leftJoin(categories, eq(recurrenceRules.categoryId, categories.id))
      .where(isNull(recurrenceRules.deletedAt))
      .orderBy(desc(recurrenceRules.createdAt)),
  );
}

/** Uma regra de recorrência pelo id (para o formulário de edição). */
export function useRecurrence(id: string | undefined) {
  return useLiveQuery(
    db.select().from(recurrenceRules).where(eq(recurrenceRules.id, id ?? '')),
    [id],
  );
}

/** Transações de um tipo (INCOME/EXPENSE), com a categoria associada. */
export function useTransactionsByType(type: 'INCOME' | 'EXPENSE') {
  return useLiveQuery(
    db
      .select({
        id: transactions.id,
        amountMinor: transactions.amountMinor,
        currency: transactions.currency,
        description: transactions.description,
        occurredOn: transactions.occurredOn,
        status: transactions.status,
        categoryName: categories.name,
        categoryColor: categories.color,
        categoryIcon: categories.icon,
      })
      .from(transactions)
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .where(and(isNull(transactions.deletedAt), eq(transactions.type, type)))
      .orderBy(desc(transactions.occurredOn)),
  );
}

/** Uma conta pelo id (para o formulário de edição). */
export function useAccount(id: string | undefined) {
  return useLiveQuery(
    db.select().from(accounts).where(eq(accounts.id, id ?? '')),
    [id],
  );
}

/** Uma categoria pelo id (para o formulário de edição). */
export function useCategory(id: string | undefined) {
  return useLiveQuery(
    db.select().from(categories).where(eq(categories.id, id ?? '')),
    [id],
  );
}

/** Uma transação pelo id (para o formulário de edição). */
export function useTransaction(id: string | undefined) {
  return useLiveQuery(
    db.select().from(transactions).where(eq(transactions.id, id ?? '')),
    [id],
  );
}

/** Fluxos confirmados com data e conta (base para resumos filtrados na Home). */
export function useConfirmedFlows() {
  return useLiveQuery(
    db
      .select({
        type: transactions.type,
        amountMinor: transactions.amountMinor,
        currency: transactions.currency,
        occurredOn: transactions.occurredOn,
        accountId: transactions.accountId,
      })
      .from(transactions)
      .where(and(isNull(transactions.deletedAt), eq(transactions.status, 'CONFIRMED'))),
  );
}
