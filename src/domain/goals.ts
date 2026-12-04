import { addMonths, differenceInCalendarMonths, parseISO } from 'date-fns';
import type { LedgerRow } from './balance';
import { type ISODate, monthKey, toISODate } from './dates';

/**
 * Metas de guardar dinheiro.
 * - INVESTMENT: ligada a uma conta de corretora; o aporte do mês é o que foi transferido para
 *   ela no mês, e o guardado é o saldo da corretora.
 * - SAVING (caixinha): separa parte do saldo de uma conta sem mover dinheiro; o guardado é a
 *   soma das movimentações da caixinha.
 * - EMERGENCY: reserva de emergência; funciona como corretora ou caixinha, conforme a conta.
 */
export const GOAL_KINDS = ['INVESTMENT', 'SAVING', 'EMERGENCY'] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];

export type GoalLike = {
  id: string;
  kind: GoalKind;
  accountId: string | null;
  monthlyContributionMinor: number | null;
  targetMinor: number | null;
};

/** A meta guarda numa caixinha (movimentações próprias) e não no saldo de uma corretora. */
export function usesMovements(goal: GoalLike, accountType: string | undefined): boolean {
  if (goal.kind === 'SAVING') return true;
  if (goal.kind === 'INVESTMENT') return false;
  return accountType !== 'INVESTMENT';
}

/** Quanto entrou na conta por transferência no mês (aportes), confirmado. */
export function contributedInMonth(
  accountId: string,
  ledger: readonly LedgerRow[],
  month: string,
): number {
  return ledger
    .filter(
      (r) =>
        r.type === 'TRANSFER' &&
        r.transferAccountId === accountId &&
        r.status === 'CONFIRMED' &&
        monthKey(r.occurredOn) === month,
    )
    .reduce((s, r) => s + r.amountMinor, 0);
}

/** Quanto falta aportar no mês (zero quando já aportou o planejado ou mais). */
export function contributionLeft(goal: GoalLike, contributedMinor: number): number {
  return Math.max(0, (goal.monthlyContributionMinor ?? 0) - contributedMinor);
}

/** Saldo de uma caixinha: soma das movimentações (guardar é positivo, retirar é negativo). */
export function movementsBalance(movements: readonly { amountMinor: number }[]): number {
  return movements.reduce((s, m) => s + m.amountMinor, 0);
}

/** Total separado em caixinhas em cada conta. */
export function reservedByAccount(
  goals: readonly (GoalLike & { archived?: boolean })[],
  movements: readonly { goalId: string; amountMinor: number }[],
  accountTypes: ReadonlyMap<string, string>,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const g of goals) {
    if (g.archived || !g.accountId || !usesMovements(g, accountTypes.get(g.accountId))) continue;
    const v = movementsBalance(movements.filter((m) => m.goalId === g.id));
    out.set(g.accountId, (out.get(g.accountId) ?? 0) + v);
  }
  return out;
}

/** Aporte mensal para chegar ao alvo no prazo (meses cheios a partir de hoje, mínimo 1). */
export function suggestedMonthly(
  targetMinor: number,
  savedMinor: number,
  today: ISODate,
  targetDate: ISODate,
): number {
  const months = Math.max(1, differenceInCalendarMonths(parseISO(targetDate), parseISO(today)));
  return Math.max(0, Math.ceil((targetMinor - savedMinor) / months));
}

/** Mês em que o alvo é alcançado mantendo o aporte mensal (null sem aporte). */
export function reachMonth(
  targetMinor: number,
  savedMinor: number,
  monthlyMinor: number,
  today: ISODate,
): string | null {
  if (savedMinor >= targetMinor) return monthKey(today);
  if (monthlyMinor <= 0) return null;
  const months = Math.ceil((targetMinor - savedMinor) / monthlyMinor);
  return monthKey(toISODate(addMonths(parseISO(today), months)));
}

/**
 * Média mensal de saídas confirmadas nos `months` meses fechados antes do mês de `today`,
 * numa moeda. Base para a reserva de emergência.
 */
export function averageMonthlyExpenses(
  ledger: readonly (LedgerRow & { currency: string })[],
  today: ISODate,
  currency: string,
  months = 6,
): number {
  const end = monthKey(today);
  const start = monthKey(toISODate(addMonths(parseISO(today), -months)));
  const total = ledger
    .filter(
      (r) =>
        r.type === 'EXPENSE' &&
        r.status === 'CONFIRMED' &&
        r.currency === currency &&
        monthKey(r.occurredOn) >= start &&
        monthKey(r.occurredOn) < end,
    )
    .reduce((s, r) => s + r.amountMinor, 0);
  return Math.round(total / months);
}

/** Quantos meses de gasto médio o valor guardado cobre (uma casa decimal). */
export function monthsCovered(savedMinor: number, averageMinor: number): number {
  if (averageMinor <= 0) return 0;
  return Math.floor((savedMinor / averageMinor) * 10) / 10;
}
