import { and, asc, desc, eq, gte, isNotNull, isNull, lte, or, type SQL } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';
import { computeBalances, type LedgerRow } from '@/domain/balance';
import { addDaysISO, type ISODate, todayISO } from '@/domain/dates';
import type { Entry } from '@/domain/entries';
import { sortValuations } from '@/domain/assets';
import { isCreditCard } from '@/domain/balance';
import { cardDebt, type Invoice } from '@/domain/invoice';
import type { SimulationInput } from '@/domain/simulation';
import {
  invoicesForCard,
  type ProjectionInput,
  type ProjectionRule,
  virtualOccurrences,
} from '@/domain/projection';
import { occurrenceKey } from '@/domain/recurrence';
import { groupSplits, type SplitPart } from '@/domain/splits';
import { db } from './client';
import { SETTINGS_ID } from './mutations';
import {
  accounts,
  assets,
  assetValuations,
  budgets,
  categories,
  goalMovements,
  goals,
  recurrenceRules,
  settings,
  transactions,
  transactionSplits,
} from './schema';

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

/** Partes ativas dos lançamentos divididos, por id do lançamento. */
export function useSplitsMap(): ReadonlyMap<string, SplitPart[]> {
  const { data } = useLiveQuery(
    db.select().from(transactionSplits).where(isNull(transactionSplits.deletedAt)),
  );
  return useMemo(() => groupSplits(data ?? []), [data]);
}

/** Partes de um lançamento dividido (vazio se não for dividido). */
export function useTransactionSplits(id: string | undefined) {
  return useLiveQuery(
    db
      .select()
      .from(transactionSplits)
      .where(
        and(eq(transactionSplits.transactionId, id ?? ''), isNull(transactionSplits.deletedAt)),
      ),
    [id],
  );
}

/** Lançamentos não excluídos, com o mínimo para saldo, projeção e relatórios. */
export function useLedger(): LedgerEntry[] {
  const splits = useSplitsMap();
  const { data } = useLiveQuery(
    db
      .select({
        id: transactions.id,
        accountId: transactions.accountId,
        transferAccountId: transactions.transferAccountId,
        categoryId: transactions.categoryId,
        type: transactions.type,
        status: transactions.status,
        amountMinor: transactions.amountMinor,
        currency: transactions.currency,
        occurredOn: transactions.occurredOn,
        invoiceMonth: transactions.invoiceMonth,
        installmentIndex: transactions.installmentIndex,
      })
      .from(transactions)
      .where(isNull(transactions.deletedAt)),
  );
  return useMemo(
    () => (data ?? []).map((r) => ({ ...r, splits: splits.get(r.id) ?? null })),
    [data, splits],
  );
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

export type LedgerEntry = LedgerRow & {
  id: string;
  currency: string;
  categoryId: string | null;
  splits: SplitPart[] | null;
};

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
      ledger,
      rules,
      existingOccurrenceKeys: keys,
      today,
    }),
    [accs, ledger, rules, keys, today],
  );
}

export type CardSummary = { invoices: Invoice[]; debtMinor: number };

/** Faturas de cada cartão ativo, com as recorrências no cartão até um ano à frente. */
export function useCardInvoices(): ReadonlyMap<string, CardSummary> {
  const input = useProjectionInput();
  return useMemo(() => {
    const horizon = addDaysISO(input.today, 366);
    const out = new Map<string, CardSummary>();
    for (const card of input.accounts.filter(isCreditCard)) {
      const invoices = invoicesForCard(input, card, horizon);
      out.set(card.id, { invoices, debtMinor: cardDebt(invoices) });
    }
    return out;
  }, [input]);
}

/** Lançamentos do cartão e pagamentos feitos para ele, do mais novo ao mais antigo. */
export function useCardTransactions(cardId: string | undefined) {
  return useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(
        and(
          isNull(transactions.deletedAt),
          or(
            eq(transactions.accountId, cardId ?? ''),
            eq(transactions.transferAccountId, cardId ?? ''),
          ),
        ),
      )
      .orderBy(desc(transactions.occurredOn)),
    [cardId],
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
  const splits = useSplitsMap();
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
        installmentGroupId: transactions.installmentGroupId,
        installmentIndex: transactions.installmentIndex,
        installmentCount: transactions.installmentCount,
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
      label: r.installmentIndex ? `${r.installmentIndex}/${r.installmentCount}` : null,
      splits: splits.get(r.id) ?? null,
      installmentGroupId: r.installmentGroupId,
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
  }, [data, rules, keys, splits, today, from, to, type]);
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

/** Patrimônios não excluídos (os arquivados só com `includeArchived`), com o valor atual. */
export function useAssets(includeArchived = false) {
  const { data: rows } = useLiveQuery(
    db
      .select()
      .from(assets)
      .where(
        includeArchived
          ? isNull(assets.deletedAt)
          : and(isNull(assets.deletedAt), eq(assets.archived, false)),
      )
      .orderBy(assets.archived, assets.name),
    [includeArchived],
  );
  const { data: vals } = useLiveQuery(
    db.select().from(assetValuations).where(isNull(assetValuations.deletedAt)),
  );
  return useMemo(() => {
    const byAsset = new Map<string, NonNullable<typeof vals>>();
    for (const v of vals ?? []) byAsset.set(v.assetId, [...(byAsset.get(v.assetId) ?? []), v]);
    return (rows ?? []).map((a) => {
      const latest = sortValuations(
        (byAsset.get(a.id) ?? []).map((v) => ({ ...v, createdAt: v.createdAt.getTime() })),
      )[0];
      return { ...a, valueMinor: latest?.valueMinor ?? null, valuedOn: latest?.valuedOn ?? null };
    });
  }, [rows, vals]);
}

export function useAsset(id: string | undefined) {
  return useLiveQuery(
    db
      .select()
      .from(assets)
      .where(eq(assets.id, id ?? '')),
    [id],
  );
}

/** Avaliações de um patrimônio, da mais recente para a mais antiga. */
export function useAssetValuations(id: string | undefined) {
  const { data } = useLiveQuery(
    db
      .select()
      .from(assetValuations)
      .where(and(eq(assetValuations.assetId, id ?? ''), isNull(assetValuations.deletedAt))),
    [id],
  );
  return useMemo(
    () => sortValuations((data ?? []).map((v) => ({ ...v, createdAt: v.createdAt.getTime() }))),
    [data],
  );
}

/** Lançamentos ligados a um patrimônio, do mais novo ao mais antigo. */
export function useAssetTransactions(id: string | undefined) {
  return useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(and(eq(transactions.assetId, id ?? ''), isNull(transactions.deletedAt)))
      .orderBy(desc(transactions.occurredOn)),
    [id],
  );
}

/** Descrição e patrimônio dos lançamentos ligados a algum patrimônio, para sugerir o vínculo. */
export function useAssetHistory() {
  const { data } = useLiveQuery(
    db
      .select({
        description: transactions.description,
        assetId: transactions.assetId,
        occurredOn: transactions.occurredOn,
      })
      .from(transactions)
      .where(and(isNotNull(transactions.assetId), isNull(transactions.deletedAt))),
  );
  return data ?? [];
}

/** Linhas de orçamento não excluídas. */
export function useBudgets() {
  const { data } = useLiveQuery(db.select().from(budgets).where(isNull(budgets.deletedAt)));
  return data ?? [];
}

export function useBudget(id: string | undefined) {
  return useLiveQuery(
    db
      .select()
      .from(budgets)
      .where(eq(budgets.id, id ?? '')),
    [id],
  );
}

/**
 * Lançamentos que contam como gasto no orçamento: os gravados e, com previstos ligados, as
 * ocorrências futuras das recorrências até `until`.
 */
export function useSpendRows(includeProjected: boolean, until: ISODate) {
  const input = useProjectionInput();
  return useMemo(() => {
    if (!includeProjected) return input.ledger;
    const virtual = virtualOccurrences(
      input.rules,
      addDaysISO(input.today, 1),
      until,
      input.existingOccurrenceKeys,
    ).map((v) => ({ ...v, status: 'PROJECTED' as const, splits: null }));
    return [...input.ledger, ...virtual];
  }, [input, includeProjected, until]);
}

/** Metas não excluídas (as arquivadas só com `includeArchived`). */
export function useGoals(includeArchived = false) {
  const { data } = useLiveQuery(
    db
      .select()
      .from(goals)
      .where(
        includeArchived
          ? isNull(goals.deletedAt)
          : and(isNull(goals.deletedAt), eq(goals.archived, false)),
      )
      .orderBy(goals.archived, goals.name),
    [includeArchived],
  );
  return data ?? [];
}

export function useGoal(id: string | undefined) {
  return useLiveQuery(
    db
      .select()
      .from(goals)
      .where(eq(goals.id, id ?? '')),
    [id],
  );
}

/** Movimentações não excluídas de todas as caixinhas. */
export function useGoalMovements() {
  const { data } = useLiveQuery(
    db.select().from(goalMovements).where(isNull(goalMovements.deletedAt)),
  );
  return data ?? [];
}

/** Tudo o que a projeção com metas precisa: projeção comum, orçamentos e metas. */
export function useSimulationInput(): SimulationInput {
  const input = useProjectionInput();
  const budgetRows = useBudgets();
  const goalRows = useGoals();
  return useMemo(
    () => ({ ...input, budgets: budgetRows, goals: goalRows }),
    [input, budgetRows, goalRows],
  );
}

/** Patrimônios não excluídos (arquivados inclusos) com todas as avaliações, para o histórico. */
export function useNetWorthAssets() {
  const { data: rows } = useLiveQuery(db.select().from(assets).where(isNull(assets.deletedAt)));
  const { data: vals } = useLiveQuery(
    db.select().from(assetValuations).where(isNull(assetValuations.deletedAt)),
  );
  return useMemo(
    () =>
      (rows ?? []).map((a) => ({
        kind: a.kind,
        currency: a.currency,
        valuations: (vals ?? [])
          .filter((v) => v.assetId === a.id)
          .map((v) => ({ ...v, createdAt: v.createdAt.getTime() })),
      })),
    [rows, vals],
  );
}

/** Saídas confirmadas dos últimos 400 dias, para procurar assinaturas. */
export function useSubscriptionCandidates() {
  const since = addDaysISO(todayISO(), -400);
  const { data } = useLiveQuery(
    db
      .select({
        accountId: transactions.accountId,
        categoryId: transactions.categoryId,
        amountMinor: transactions.amountMinor,
        currency: transactions.currency,
        description: transactions.description,
        occurredOn: transactions.occurredOn,
        recurrenceId: transactions.recurrenceId,
      })
      .from(transactions)
      .where(
        and(
          isNull(transactions.deletedAt),
          eq(transactions.type, 'EXPENSE'),
          eq(transactions.status, 'CONFIRMED'),
          gte(transactions.occurredOn, since),
        ),
      ),
    [since],
  );
  return data ?? [];
}

/** O que a revisão de uma importação precisa: ids já importados, histórico e previstos da conta. */
export function useImportContext(accountId: string | null) {
  const { data: rows } = useLiveQuery(
    db
      .select({
        id: transactions.id,
        accountId: transactions.accountId,
        externalId: transactions.externalId,
        description: transactions.description,
        categoryId: transactions.categoryId,
        assetId: transactions.assetId,
        type: transactions.type,
        status: transactions.status,
        amountMinor: transactions.amountMinor,
        occurredOn: transactions.occurredOn,
      })
      .from(transactions)
      .where(isNull(transactions.deletedAt)),
  );
  return useMemo(() => {
    const all = rows ?? [];
    const mine = all.filter((r) => r.accountId === accountId);
    return {
      externalIds: new Set(mine.flatMap((r) => (r.externalId ? [r.externalId] : []))),
      history: all,
      projected: mine.filter((r) => r.status === 'PROJECTED'),
    };
  }, [rows, accountId]);
}

/** Lançamentos confirmados de um ano, com descrição, patrimônio e partes, para a retrospectiva. */
export function useYearRows(year: string) {
  const splits = useSplitsMap();
  const { data } = useLiveQuery(
    db
      .select({
        id: transactions.id,
        accountId: transactions.accountId,
        transferAccountId: transactions.transferAccountId,
        type: transactions.type,
        status: transactions.status,
        amountMinor: transactions.amountMinor,
        currency: transactions.currency,
        occurredOn: transactions.occurredOn,
        categoryId: transactions.categoryId,
        description: transactions.description,
        assetId: transactions.assetId,
      })
      .from(transactions)
      .where(
        and(
          isNull(transactions.deletedAt),
          eq(transactions.status, 'CONFIRMED'),
          gte(transactions.occurredOn, `${year}-01-01`),
          lte(transactions.occurredOn, `${year}-12-31`),
        ),
      ),
    [year],
  );
  return useMemo(
    () => (data ?? []).map((r) => ({ ...r, splits: splits.get(r.id) ?? null })),
    [data, splits],
  );
}
