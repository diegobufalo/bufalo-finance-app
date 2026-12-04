import { and, asc, desc, eq, gte, isNotNull, isNull, lte, type SQL } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';
import { computeBalances, type LedgerRow } from '@/domain/balance';
import { addDaysISO, type ISODate, todayISO } from '@/domain/dates';
import type { Entry } from '@/domain/entries';
import { type ProjectionInput, type ProjectionRule, virtualOccurrences } from '@/domain/projection';
import { occurrenceKey } from '@/domain/recurrence';
import { db } from './client';
import { SETTINGS_ID } from './mutations';
import { accounts, categories, recurrenceRules, settings, transactions } from './schema';

export function useSettings() {
  const { data } = useLiveQuery(db.select().from(settings).where(eq(settings.id, SETTINGS_ID)));
  return data?.[0];
}

/** Categorias ativas, opcionalmente de um tipo. */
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
    [kind],
  );
}

/** Todas as categorias, inclusive excluídas, para mostrar nomes no histórico. */
export function useCategoryMap() {
  const { data } = useLiveQuery(db.select().from(categories));
  return useMemo(() => new Map((data ?? []).map((c) => [c.id, c])), [data]);
}

/** Contas não excluídas; as arquivadas só com `includeArchived`. */
export function useAccounts(includeArchived = false) {
  return useLiveQuery(
    db
      .select()
      .from(accounts)
      .where(
        includeArchived
          ? isNull(accounts.deletedAt)
          : and(isNull(accounts.deletedAt), eq(accounts.archived, false)),
      )
      .orderBy(accounts.archived, accounts.name),
    [includeArchived],
  );
}

/** Lançamentos não excluídos, com o mínimo para saldo, projeção e relatórios. */
export function useLedger() {
  const { data } = useLiveQuery(
    db
      .select({
        accountId: transactions.accountId,
        transferAccountId: transactions.transferAccountId,
        categoryId: transactions.categoryId,
        type: transactions.type,
        status: transactions.status,
        amountMinor: transactions.amountMinor,
        currency: transactions.currency,
        occurredOn: transactions.occurredOn,
      })
      .from(transactions)
      .where(isNull(transactions.deletedAt)),
  );
  return data ?? [];
}

/** Regras ativas e não excluídas. */
export function useActiveRules(): ProjectionRule[] {
  const { data } = useLiveQuery(
    db
      .select()
      .from(recurrenceRules)
      .where(and(isNull(recurrenceRules.deletedAt), eq(recurrenceRules.active, true))),
  );
  return useMemo(
    () =>
      (data ?? []).map((r) => ({
        id: r.id,
        accountId: r.accountId,
        categoryId: r.categoryId,
        type: r.type,
        amountMinor: r.amountMinor,
        currency: r.currency,
        description: r.description,
        frequency: r.frequency,
        intervalCount: r.intervalCount,
        startDate: r.startDate,
        endDate: r.endDate,
        count: r.count,
        handledThrough: r.lastGeneratedDate,
      })),
    [data],
  );
}

/** Chaves das ocorrências já gravadas, inclusive excluídas. */
export function useOccurrenceKeys(): ReadonlySet<string> {
  const { data } = useLiveQuery(
    db
      .select({
        recurrenceId: transactions.recurrenceId,
        occurrenceDate: transactions.occurrenceDate,
      })
      .from(transactions)
      .where(and(isNotNull(transactions.recurrenceId), isNotNull(transactions.occurrenceDate))),
  );
  return useMemo(
    () => new Set((data ?? []).map((r) => occurrenceKey(r.recurrenceId!, r.occurrenceDate!))),
    [data],
  );
}

export type LedgerEntry = LedgerRow & { currency: string; categoryId: string | null };

/** Tudo o que a projeção precisa, das contas ativas. */
export function useProjectionInput(): Omit<ProjectionInput, 'accounts' | 'ledger'> & {
  accounts: NonNullable<ReturnType<typeof useAccounts>['data']>;
  ledger: LedgerEntry[];
} {
  const { data: accs } = useAccounts();
  const ledger = useLedger();
  const rules = useActiveRules();
  const keys = useOccurrenceKeys();
  const today = todayISO();
  return useMemo(
    () => ({
      accounts: accs ?? [],
      ledger: ledger as LedgerEntry[],
      rules,
      existingOccurrenceKeys: keys,
      today,
    }),
    [accs, ledger, rules, keys, today],
  );
}

/** Contas ativas com o saldo atual calculado. */
export function useAccountsWithBalance(includeArchived = false) {
  const { data: accs } = useAccounts(includeArchived);
  const ledger = useLedger();
  const today = todayISO();
  return useMemo(() => {
    const bal = computeBalances(accs ?? [], ledger as LedgerRow[], today);
    return (accs ?? []).map((a) => ({
      ...a,
      balanceMinor: bal.get(a.id) ?? a.openingBalanceMinor,
    }));
  }, [accs, ledger, today]);
}

export type UpcomingItem = {
  id: string;
  /** false = ocorrência calculada, ainda sem lançamento gravado. */
  stored: boolean;
  ruleId: string | null;
  occurrenceDate: ISODate | null;
  accountId: string;
  categoryId: string | null;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amountMinor: number;
  currency: string;
  description: string | null;
  occurredOn: ISODate;
};

/**
 * Próximos vencimentos até `until`: lançamentos previstos gravados (inclusive vencidos) e
 * ocorrências de recorrência calculadas a partir de amanhã.
 */
export function useUpcoming(until: ISODate): UpcomingItem[] {
  const input = useProjectionInput();
  const { data: pending } = useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(
        and(
          isNull(transactions.deletedAt),
          eq(transactions.status, 'PROJECTED'),
          lte(transactions.occurredOn, until),
        ),
      )
      .orderBy(asc(transactions.occurredOn)),
    [until],
  );
  return useMemo(() => {
    const stored: UpcomingItem[] = (pending ?? []).map((p) => ({
      id: p.id,
      stored: true,
      ruleId: p.recurrenceId,
      occurrenceDate: p.occurrenceDate,
      accountId: p.accountId,
      categoryId: p.categoryId,
      type: p.type,
      amountMinor: p.amountMinor,
      currency: p.currency,
      description: p.description,
      occurredOn: p.occurredOn,
    }));
    const virtual: UpcomingItem[] = virtualOccurrences(
      input.rules,
      addDaysISO(input.today, 1),
      until,
      input.existingOccurrenceKeys,
    ).map((v) => ({
      id: v.id,
      stored: false,
      ruleId: v.ruleId,
      occurrenceDate: v.occurredOn,
      accountId: v.accountId,
      categoryId: v.categoryId,
      type: v.type,
      amountMinor: v.amountMinor,
      currency: v.currency,
      description: v.label ? `${v.description ?? ''} (${v.label})`.trim() : v.description,
      occurredOn: v.occurredOn,
    }));
    return [...stored, ...virtual].sort((a, b) => a.occurredOn.localeCompare(b.occurredOn));
  }, [pending, input.rules, input.existingOccurrenceKeys, input.today, until]);
}

/**
 * Entradas ou saídas num intervalo: os lançamentos gravados e, a partir de amanhã, as
 * ocorrências das recorrências que ainda não foram gravadas. Sem `to`, as ocorrências vão
 * até 12 meses à frente.
 */
export function useEntries(
  type: 'INCOME' | 'EXPENSE',
  from: ISODate | null,
  to: ISODate | null,
): Entry[] {
  const rules = useActiveRules();
  const keys = useOccurrenceKeys();
  const today = todayISO();
  const conds: SQL[] = [isNull(transactions.deletedAt), eq(transactions.type, type)];
  if (from) conds.push(gte(transactions.occurredOn, from));
  if (to) conds.push(lte(transactions.occurredOn, to));
  const { data } = useLiveQuery(
    db
      .select({
        id: transactions.id,
        recurrenceId: transactions.recurrenceId,
        occurrenceDate: transactions.occurrenceDate,
        accountId: transactions.accountId,
        categoryId: transactions.categoryId,
        status: transactions.status,
        amountMinor: transactions.amountMinor,
        currency: transactions.currency,
        description: transactions.description,
        occurredOn: transactions.occurredOn,
      })
      .from(transactions)
      .where(and(...conds)),
    [type, from, to],
  );
  return useMemo(() => {
    const stored: Entry[] = (data ?? []).map((r) => ({
      id: r.id,
      stored: true,
      ruleId: r.recurrenceId,
      occurrenceDate: r.occurrenceDate,
      accountId: r.accountId,
      categoryId: r.categoryId,
      type,
      status: r.status,
      amountMinor: r.amountMinor,
      currency: r.currency,
      description: r.description,
      occurredOn: r.occurredOn,
      label: null,
    }));
    const tomorrow = addDaysISO(today, 1);
    const vFrom = from && from > tomorrow ? from : tomorrow;
    const vTo = to ?? addDaysISO(today, 366);
    const virtual: Entry[] = virtualOccurrences(
      rules.filter((r) => r.type === type),
      vFrom,
      vTo,
      keys,
    ).map((v) => ({
      id: v.id,
      stored: false,
      ruleId: v.ruleId,
      occurrenceDate: v.occurredOn,
      accountId: v.accountId,
      categoryId: v.categoryId,
      type,
      status: 'PROJECTED',
      amountMinor: v.amountMinor,
      currency: v.currency,
      description: v.description,
      occurredOn: v.occurredOn,
      label: v.label,
    }));
    return [...stored, ...virtual];
  }, [data, rules, keys, today, from, to, type]);
}

/** Regras de recorrência não excluídas, com conta e categoria. */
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
        count: recurrenceRules.count,
        endDate: recurrenceRules.endDate,
        active: recurrenceRules.active,
        autoConfirm: recurrenceRules.autoConfirm,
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

export function useRecurrence(id: string | undefined) {
  return useLiveQuery(
    db
      .select()
      .from(recurrenceRules)
      .where(eq(recurrenceRules.id, id ?? '')),
    [id],
  );
}

export function useAccount(id: string | undefined) {
  return useLiveQuery(
    db
      .select()
      .from(accounts)
      .where(eq(accounts.id, id ?? '')),
    [id],
  );
}

export function useCategory(id: string | undefined) {
  return useLiveQuery(
    db
      .select()
      .from(categories)
      .where(eq(categories.id, id ?? '')),
    [id],
  );
}

export function useTransaction(id: string | undefined) {
  return useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(eq(transactions.id, id ?? '')),
    [id],
  );
}
