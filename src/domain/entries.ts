import type { TxStatus } from './balance';
import type { CurrencyCode } from './currency';
import type { ISODate } from './dates';
import { amountForCategory, categoryAmounts, type SplitPart } from './splits';

/** Lançamento exibido nas listas: gravado no banco ou ocorrência calculada de recorrência. */
export type Entry = {
  id: string;
  /** false = ocorrência calculada, ainda sem lançamento gravado. */
  stored: boolean;
  ruleId: string | null;
  occurrenceDate: ISODate | null;
  accountId: string;
  categoryId: string | null;
  type: 'INCOME' | 'EXPENSE';
  status: TxStatus;
  amountMinor: number;
  currency: string;
  description: string | null;
  occurredOn: ISODate;
  /** Ex.: "3/12" numa compra parcelada. */
  label: string | null;
  /** Partes por categoria, quando o lançamento é dividido. */
  splits?: SplitPart[] | null;
  /** Grupo das parcelas de uma compra parcelada no cartão. */
  installmentGroupId?: string | null;
};

/** Realizado, previsto ou previsto com data já passada. */
export type EntryState = 'done' | 'planned' | 'overdue';

export function entryState(e: Pick<Entry, 'status' | 'occurredOn'>, today: ISODate): EntryState {
  if (e.status === 'CONFIRMED') return 'done';
  return e.occurredOn < today ? 'overdue' : 'planned';
}

export type StatusFilter = 'all' | 'done' | 'planned';

/** Valor de filtro para "lançamentos sem categoria". */
export const NO_CATEGORY = '__none__';

export type EntryFilter = {
  status: StatusFilter;
  /** null = qualquer categoria; NO_CATEGORY = sem categoria. */
  categoryId: string | null;
  /** null = qualquer conta. */
  accountId: string | null;
};

export const emptyFilter: EntryFilter = { status: 'all', categoryId: null, accountId: null };

export function matchesFilter(e: Entry, f: EntryFilter, today: ISODate): boolean {
  if (f.status !== 'all') {
    const done = entryState(e, today) === 'done';
    if (f.status === 'done' ? !done : done) return false;
  }
  if (f.categoryId !== null) {
    const wanted = f.categoryId === NO_CATEGORY ? null : f.categoryId;
    if (!categoryAmounts(e, e.splits).some((p) => p.categoryId === wanted)) return false;
  }
  if (f.accountId !== null && e.accountId !== f.accountId) return false;
  return true;
}

export type Share = { key: string; totalMinor: number; count: number; share: number };

export type Breakdown = {
  currency: CurrencyCode;
  totalMinor: number;
  doneMinor: number;
  plannedMinor: number;
  overdueMinor: number;
  overdueCount: number;
  count: number;
  /** Chave = id da categoria ou NO_CATEGORY; do maior para o menor. */
  byCategory: Share[];
  /** Chave = id da conta; do maior para o menor. */
  byAccount: Share[];
};

function shares(map: Map<string, { total: number; count: number }>, total: number): Share[] {
  return [...map.entries()]
    .map(([key, v]) => ({
      key,
      totalMinor: v.total,
      count: v.count,
      share: total > 0 ? v.total / total : 0,
    }))
    .sort((a, b) => b.totalMinor - a.totalMinor || a.key.localeCompare(b.key));
}

/**
 * Totais por moeda: realizado, previsto (ainda no prazo) e atrasado, e a divisão por
 * categoria e por conta. Moedas diferentes nunca são somadas.
 */
export function breakdown(entries: Entry[], today: ISODate): Breakdown[] {
  const byCurrency = new Map<
    string,
    {
      b: Omit<Breakdown, 'byCategory' | 'byAccount'>;
      cats: Map<string, { total: number; count: number }>;
      accs: Map<string, { total: number; count: number }>;
    }
  >();
  for (const e of entries) {
    let acc = byCurrency.get(e.currency);
    if (!acc) {
      acc = {
        b: {
          currency: e.currency as CurrencyCode,
          totalMinor: 0,
          doneMinor: 0,
          plannedMinor: 0,
          overdueMinor: 0,
          overdueCount: 0,
          count: 0,
        },
        cats: new Map(),
        accs: new Map(),
      };
      byCurrency.set(e.currency, acc);
    }
    const state = entryState(e, today);
    acc.b.totalMinor += e.amountMinor;
    acc.b.count += 1;
    if (state === 'done') acc.b.doneMinor += e.amountMinor;
    else if (state === 'planned') acc.b.plannedMinor += e.amountMinor;
    else {
      acc.b.overdueMinor += e.amountMinor;
      acc.b.overdueCount += 1;
    }
    for (const p of categoryAmounts(e, e.splits)) {
      const catKey = p.categoryId ?? NO_CATEGORY;
      const c = acc.cats.get(catKey) ?? { total: 0, count: 0 };
      acc.cats.set(catKey, { total: c.total + p.amountMinor, count: c.count + 1 });
    }
    const a = acc.accs.get(e.accountId) ?? { total: 0, count: 0 };
    acc.accs.set(e.accountId, { total: a.total + e.amountMinor, count: a.count + 1 });
  }
  return [...byCurrency.values()]
    .map(({ b, cats, accs }) => ({
      ...b,
      byCategory: shares(cats, b.totalMinor),
      byAccount: shares(accs, b.totalMinor),
    }))
    .sort((a, b) => b.count - a.count || a.currency.localeCompare(b.currency));
}

/**
 * Com filtro de categoria, um lançamento dividido passa a valer só a parte dessa categoria,
 * para os totais da lista baterem com a divisão por categoria.
 */
export function focusCategory(e: Entry, categoryId: string | null): Entry {
  if (categoryId === null || !e.splits?.length) return e;
  const wanted = categoryId === NO_CATEGORY ? null : categoryId;
  return { ...e, amountMinor: amountForCategory(e, e.splits, wanted) };
}

/**
 * Ordem da lista: com "previstos" a próxima data vem primeiro; nos demais, a mais recente.
 * No mesmo dia, previstos antes de realizados.
 */
export function sortEntries(entries: Entry[], status: StatusFilter): Entry[] {
  const dir = status === 'planned' ? 1 : -1;
  return [...entries].sort(
    (a, b) =>
      dir * a.occurredOn.localeCompare(b.occurredOn) ||
      (a.status === b.status ? 0 : a.status === 'PROJECTED' ? -1 : 1) ||
      a.id.localeCompare(b.id),
  );
}

/** Busca sem diferenciar maiúsculas nem acentos. */
export function normalizeSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}
