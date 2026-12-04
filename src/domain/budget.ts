import { addMonthKey } from './invoice';
import { type ISODate, monthKey } from './dates';
import { categoryAmounts, type SplitPart } from './splits';

/**
 * Orçamento mensal por categoria. Uma linha sem mês vale todo mês a partir de `startMonth`;
 * uma linha com mês troca o valor só naquele mês. Com `rollover`, a sobra (ou o estouro) dos
 * meses anteriores, desde `startMonth`, soma no disponível do mês. Nada disso é gravado: sai
 * das linhas de orçamento e dos lançamentos, então mudar um lançamento antigo já corrige tudo.
 */

export type BudgetRow = {
  id: string;
  categoryId: string;
  currency: string;
  amountMinor: number;
  /** 'yyyy-MM' quando vale só naquele mês; null = todo mês. */
  month: string | null;
  /** Primeiro mês em que a linha "todo mês" vale. */
  startMonth: string;
  rollover: boolean;
};

export type SpendRow = {
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  status: 'CONFIRMED' | 'PROJECTED';
  amountMinor: number;
  currency: string;
  occurredOn: ISODate;
  categoryId: string | null;
  splits?: readonly SplitPart[] | null;
};

/** Limite da categoria no mês: a linha do mês, se houver, senão a de todo mês. */
export function limitFor(
  rows: readonly BudgetRow[],
  categoryId: string,
  currency: string,
  month: string,
): BudgetRow | undefined {
  const mine = rows.filter((r) => r.categoryId === categoryId && r.currency === currency);
  return (
    mine.find((r) => r.month === month) ??
    mine.find((r) => r.month === null && r.startMonth <= month)
  );
}

/**
 * Gasto por categoria e mês numa moeda: só saídas, pelas partes quando o lançamento é
 * dividido. Sem `includeProjected`, só as confirmadas.
 */
export function spendingByMonth(
  rows: readonly SpendRow[],
  currency: string,
  includeProjected: boolean,
): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (r.type !== 'EXPENSE' || r.currency !== currency) continue;
    if (!includeProjected && r.status !== 'CONFIRMED') continue;
    const month = monthKey(r.occurredOn);
    const byCat = out.get(month) ?? new Map<string, number>();
    for (const p of categoryAmounts(r, r.splits)) {
      if (!p.categoryId) continue;
      byCat.set(p.categoryId, (byCat.get(p.categoryId) ?? 0) + p.amountMinor);
    }
    out.set(month, byCat);
  }
  return out;
}

export type BudgetLevel = 'ok' | 'warn' | 'over';

/** Verde até 80% do disponível, amarelo até 100%, vermelho acima. */
export function budgetLevel(spentMinor: number, availableMinor: number): BudgetLevel {
  if (spentMinor > availableMinor) return 'over';
  if (availableMinor > 0 && spentMinor >= availableMinor * 0.8) return 'warn';
  return 'ok';
}

export type CategoryBudget = {
  categoryId: string;
  /** Linha que define o limite do mês (para editar). */
  budgetId: string;
  limitMinor: number;
  /** Sobra (positivo) ou estouro (negativo) que veio dos meses anteriores. */
  carryMinor: number;
  availableMinor: number;
  spentMinor: number;
  share: number;
  level: BudgetLevel;
  rollover: boolean;
  onlyThisMonth: boolean;
};

/** Categorias com orçamento no mês, numa moeda, com gasto, sobra acumulada e nível. */
export function monthBudgets(
  rows: readonly BudgetRow[],
  spending: Map<string, Map<string, number>>,
  month: string,
  currency: string,
): CategoryBudget[] {
  const categories = [
    ...new Set(rows.filter((r) => r.currency === currency).map((r) => r.categoryId)),
  ];
  const out: CategoryBudget[] = [];
  for (const categoryId of categories) {
    const row = limitFor(rows, categoryId, currency, month);
    if (!row) continue;
    const base = rows.find(
      (r) => r.categoryId === categoryId && r.currency === currency && r.month === null,
    );
    let carryMinor = 0;
    if (base?.rollover) {
      for (let m = base.startMonth; m < month; m = addMonthKey(m, 1)) {
        const limit = limitFor(rows, categoryId, currency, m)?.amountMinor ?? 0;
        carryMinor += limit - (spending.get(m)?.get(categoryId) ?? 0);
      }
    }
    const spentMinor = spending.get(month)?.get(categoryId) ?? 0;
    const availableMinor = row.amountMinor + carryMinor;
    out.push({
      categoryId,
      budgetId: row.id,
      limitMinor: row.amountMinor,
      carryMinor,
      availableMinor,
      spentMinor,
      share: availableMinor > 0 ? spentMinor / availableMinor : spentMinor > 0 ? 1 : 0,
      level: budgetLevel(spentMinor, availableMinor),
      rollover: base?.rollover ?? false,
      onlyThisMonth: row.month !== null,
    });
  }
  return out.sort((a, b) => b.share - a.share || a.categoryId.localeCompare(b.categoryId));
}

/** Soma dos orçamentos do mês. */
export function budgetTotals(list: readonly CategoryBudget[]) {
  const availableMinor = list.reduce((s, b) => s + b.availableMinor, 0);
  const spentMinor = list.reduce((s, b) => s + b.spentMinor, 0);
  return { availableMinor, spentMinor, level: budgetLevel(spentMinor, availableMinor) };
}

/**
 * Alertas a disparar: categorias que chegaram a 80% ou passaram de 100% e ainda não foram
 * avisadas nesse nível no mês. `sent` guarda as chaves já avisadas ('mês:categoria:nível').
 */
export function pendingBudgetAlerts(
  list: readonly CategoryBudget[],
  month: string,
  sent: ReadonlySet<string>,
): { key: string; categoryId: string; level: 'warn' | 'over' }[] {
  const out: { key: string; categoryId: string; level: 'warn' | 'over' }[] = [];
  for (const b of list) {
    if (b.level === 'ok') continue;
    const key = `${month}:${b.categoryId}:${b.level}`;
    if (!sent.has(key)) out.push({ key, categoryId: b.categoryId, level: b.level });
  }
  return out;
}
