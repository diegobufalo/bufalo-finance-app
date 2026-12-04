import { addMonths, parseISO } from 'date-fns';
import type { CurrencyCode } from './currency';
import { type ISODate, monthKey, toISODate } from './dates';

type FlowRow = {
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amountMinor: number;
  currency: string;
  occurredOn: ISODate;
  categoryId: string | null;
};

/** Gastos de um mês por categoria, numa moeda, do maior para o menor. */
export function expensesByCategory(rows: FlowRow[], month: string, currency: CurrencyCode) {
  const map = new Map<string | null, number>();
  for (const r of rows) {
    if (r.type !== 'EXPENSE' || r.currency !== currency || monthKey(r.occurredOn) !== month)
      continue;
    map.set(r.categoryId, (map.get(r.categoryId) ?? 0) + r.amountMinor);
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
