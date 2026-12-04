import { addMonths, parseISO } from 'date-fns';
import type { CurrencyCode } from './currency';
import { type ISODate, monthKey, toISODate } from './dates';
import { categoryAmounts, type SplitPart } from './splits';

type FlowRow = {
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amountMinor: number;
  currency: string;
  occurredOn: ISODate;
  categoryId: string | null;
  splits?: readonly SplitPart[] | null;
};

/** Gastos de um mês por categoria, numa moeda, do maior para o menor. */
export function expensesByCategory(rows: FlowRow[], month: string, currency: CurrencyCode) {
  const map = new Map<string | null, number>();
  for (const r of rows) {
    if (r.type !== 'EXPENSE' || r.currency !== currency || monthKey(r.occurredOn) !== month)
      continue;
    for (const p of categoryAmounts(r, r.splits))
      map.set(p.categoryId, (map.get(p.categoryId) ?? 0) + p.amountMinor);
  }
  const items = [...map.entries()].map(([categoryId, totalMinor]) => ({ categoryId, totalMinor }));
  const total = items.reduce((s, i) => s + i.totalMinor, 0);
  return items
    .sort((a, b) => b.totalMinor - a.totalMinor)
    .map((i) => ({ ...i, share: total > 0 ? i.totalMinor / total : 0 }));
}

/** Entradas e saídas dos últimos `months` meses até o mês de `ref`, numa moeda. */
export function monthlyEvolution(
  rows: FlowRow[],
  ref: ISODate,
  months: number,
  currency: CurrencyCode,
) {
  const keys = Array.from({ length: months }, (_, i) =>
    monthKey(toISODate(addMonths(parseISO(ref), i - months + 1))),
  );
  const map = new Map(keys.map((k) => [k, { income: 0, expense: 0 }]));
  for (const r of rows) {
    if (r.currency !== currency) continue;
    const t = map.get(monthKey(r.occurredOn));
    if (!t) continue;
    if (r.type === 'INCOME') t.income += r.amountMinor;
    else if (r.type === 'EXPENSE') t.expense += r.amountMinor;
  }
  return keys.map((month) => ({ month, ...map.get(month)! }));
}

export type CategoryVariation = {
  categoryId: string | null;
  currentMinor: number;
  /** Média dos meses anteriores, proporcional ao dia quando o mês ainda está correndo. */
  expectedMinor: number;
  diffMinor: number;
  /** Variação relativa à média (0,4 = 40% acima); null quando não havia média. */
  ratio: number | null;
};

/**
 * Gasto de cada categoria no mês contra a média dos `months` meses anteriores. Se o mês é o
 * de `today`, a média é proporcional aos dias já passados (no dia 10 de um mês de 30 dias,
 * conta um terço). Ordenado pela maior diferença, para cima ou para baixo.
 */
export function compareWithAverage(
  rows: FlowRow[],
  month: string,
  currency: CurrencyCode,
  today: ISODate,
  months = 3,
): CategoryVariation[] {
  const first = parseISO(`${month}-01`);
  const previous = new Set(
    Array.from({ length: months }, (_, i) => monthKey(toISODate(addMonths(first, -i - 1)))),
  );
  const current = new Map<string | null, number>();
  const past = new Map<string | null, number>();
  for (const r of rows) {
    if (r.type !== 'EXPENSE' || r.currency !== currency) continue;
    const m = monthKey(r.occurredOn);
    const target = m === month ? current : previous.has(m) ? past : null;
    if (!target) continue;
    for (const p of categoryAmounts(r, r.splits))
      target.set(p.categoryId, (target.get(p.categoryId) ?? 0) + p.amountMinor);
  }

  let fraction = 1;
  if (monthKey(today) === month) {
    const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    fraction = Number(today.slice(8)) / days;
  }
  const ids = new Set([...current.keys(), ...past.keys()]);
  return [...ids]
    .map((categoryId) => {
      const currentMinor = current.get(categoryId) ?? 0;
      const expectedMinor = Math.round(((past.get(categoryId) ?? 0) / months) * fraction);
      const diffMinor = currentMinor - expectedMinor;
      return {
        categoryId,
        currentMinor,
        expectedMinor,
        diffMinor,
        ratio: expectedMinor > 0 ? diffMinor / expectedMinor : null,
      };
    })
    .sort((a, b) => Math.abs(b.diffMinor) - Math.abs(a.diffMinor));
}
