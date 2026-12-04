import { categoryAmounts, type SplitPart } from './splits';
import type { ISODate } from './dates';

export type ReviewRow = {
  id: string;
  accountId: string;
  transferAccountId: string | null;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  status: 'CONFIRMED' | 'PROJECTED';
  amountMinor: number;
  currency: string;
  occurredOn: ISODate;
  categoryId: string | null;
  description?: string | null;
  assetId?: string | null;
  splits?: readonly SplitPart[] | null;
};

export type YearReview = {
  year: string;
  incomeMinor: number;
  expenseMinor: number;
  /** Categoria com mais saídas e quanto ela levou. */
  topCategory: { categoryId: string | null; totalMinor: number; share: number } | null;
  biggestExpense: ReviewRow | null;
  /** Mês fechado do ano com menos saídas (só meses com alguma saída). */
  cheapestMonth: { month: string; totalMinor: number } | null;
  monthly: { month: string; expenseMinor: number }[];
  /** Transferências confirmadas para corretoras. */
  investedMinor: number;
  /** Saídas menos entradas ligadas a cada patrimônio. */
  assetCosts: { assetId: string; totalMinor: number }[];
};

/**
 * Resumo do ano numa moeda, só com lançamentos confirmados. Meses ainda não terminados em
 * `today` ficam de fora da escolha do mês mais econômico.
 */
export function yearReview(
  rows: readonly ReviewRow[],
  year: string,
  currency: string,
  investmentAccountIds: ReadonlySet<string>,
  today: ISODate,
): YearReview {
  const mine = rows.filter(
    (r) => r.status === 'CONFIRMED' && r.currency === currency && r.occurredOn.startsWith(year),
  );
  let incomeMinor = 0;
  let expenseMinor = 0;
  let investedMinor = 0;
  let biggestExpense: ReviewRow | null = null;
  const byCat = new Map<string | null, number>();
  const byMonth = new Map<string, number>();
  const byAsset = new Map<string, number>();
  for (const r of mine) {
    if (r.type === 'TRANSFER') {
      if (r.transferAccountId && investmentAccountIds.has(r.transferAccountId))
        investedMinor += r.amountMinor;
      continue;
    }
    if (r.assetId) {
      const sign = r.type === 'EXPENSE' ? 1 : -1;
      byAsset.set(r.assetId, (byAsset.get(r.assetId) ?? 0) + sign * r.amountMinor);
    }
    if (r.type === 'INCOME') {
      incomeMinor += r.amountMinor;
      continue;
    }
    expenseMinor += r.amountMinor;
    if (!biggestExpense || r.amountMinor > biggestExpense.amountMinor) biggestExpense = r;
    const m = r.occurredOn.slice(0, 7);
    byMonth.set(m, (byMonth.get(m) ?? 0) + r.amountMinor);
    for (const p of categoryAmounts(r, r.splits))
      byCat.set(p.categoryId, (byCat.get(p.categoryId) ?? 0) + p.amountMinor);
  }

  const top = [...byCat].sort((a, b) => b[1] - a[1])[0];
  const current = today.slice(0, 7);
  const monthly = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`;
    return { month, expenseMinor: byMonth.get(month) ?? 0 };
  });
  const cheapest = monthly
    .filter((m) => m.expenseMinor > 0 && m.month < current)
    .sort((a, b) => a.expenseMinor - b.expenseMinor)[0];
  return {
    year,
    incomeMinor,
    expenseMinor,
    topCategory: top
      ? { categoryId: top[0], totalMinor: top[1], share: expenseMinor ? top[1] / expenseMinor : 0 }
      : null,
    biggestExpense,
    cheapestMonth: cheapest ? { month: cheapest.month, totalMinor: cheapest.expenseMinor } : null,
    monthly,
    investedMinor,
    assetCosts: [...byAsset]
      .map(([assetId, totalMinor]) => ({ assetId, totalMinor }))
      .sort((a, b) => b.totalMinor - a.totalMinor),
  };
}
