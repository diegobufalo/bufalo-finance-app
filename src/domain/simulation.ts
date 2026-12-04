import { addMonths, parseISO } from 'date-fns';
import { isAvailable, isInvestment } from './balance';
import { type BudgetRow, limitFor, spendingByMonth } from './budget';
import type { CurrencyCode } from './currency';
import { addDaysISO, endOfMonthISO, type ISODate, monthKey, toISODate } from './dates';
import {
  type ProjectionInput,
  projectedBalances,
  type ProjectionAccount,
  virtualOccurrences,
} from './projection';
import type { SplitPart } from './splits';

/**
 * Projeção com metas: além do que já está lançado, previsto, nas recorrências e nas faturas,
 * conta o orçamento como gasto esperado e os aportes planejados das metas de investimento.
 *
 * - Orçamento: em cada mês, cada categoria com meta gasta o maior entre a meta e o que já se
 *   sabe dela no mês (lançado, previsto ou recorrência). Só a diferença entra como gasto a
 *   mais, então uma recorrência coberta pela meta não conta duas vezes. Sai do dinheiro
 *   disponível da moeda.
 * - Aporte planejado: cada meta com conta de corretora recebe o aporte mensal; o que já está
 *   lançado como transferência para a corretora no mês conta como parte dele. A diferença sai
 *   do disponível e entra no investido.
 *
 * `overrides` troca valores de metas sem gravar nada, para simular.
 */

export type SimulationGoal = {
  id: string;
  name?: string;
  accountId: string | null;
  sourceAccountId: string | null;
  currency: string;
  monthlyContributionMinor: number | null;
};

export type SimulationInput = ProjectionInput & {
  ledger: (ProjectionInput['ledger'][number] & {
    currency: string;
    categoryId: string | null;
    splits?: readonly SplitPart[] | null;
  })[];
  budgets: readonly BudgetRow[];
  goals: readonly SimulationGoal[];
};

export type SimulationOverrides = {
  /** Limite por linha de orçamento (id da linha). */
  budgets?: ReadonlyMap<string, number>;
  /** Aporte mensal por meta (id da meta). */
  goals?: ReadonlyMap<string, number>;
};

export type SimulatedMonth = {
  month: string;
  endDate: ISODate;
  available: Map<CurrencyCode, number>;
  invested: Map<CurrencyCode, number>;
};

function add(map: Map<CurrencyCode, number>, currency: string, v: number) {
  const c = currency as CurrencyCode;
  map.set(c, (map.get(c) ?? 0) + v);
}

function sumBy(
  balances: Map<string, number>,
  accounts: readonly ProjectionAccount[],
  include: (a: ProjectionAccount) => boolean,
): Map<CurrencyCode, number> {
  const out = new Map<CurrencyCode, number>();
  for (const a of accounts) if (include(a)) add(out, a.currency, balances.get(a.id) ?? 0);
  return out;
}

/** Saldo disponível e investido no fim de cada um dos próximos `months` meses (o atual incluso). */
export function simulate(
  input: SimulationInput,
  months: number,
  overrides: SimulationOverrides = {},
): SimulatedMonth[] {
  const base = parseISO(input.today);
  const last = endOfMonthISO(toISODate(addMonths(base, months - 1)));
  const virtual = virtualOccurrences(
    input.rules,
    addDaysISO(input.today, 1),
    last,
    input.existingOccurrenceKeys,
  ).map((v) => ({ ...v, status: 'PROJECTED' as const, splits: null }));
  const known = [...input.ledger, ...virtual];

  const accountType = new Map(input.accounts.map((a) => [a.id, a.type]));
  const currencies = [...new Set(input.budgets.map((b) => b.currency))];
  const spendingByCurrency = new Map(
    currencies.map((c) => [c, spendingByMonth(known, c, true)] as const),
  );
  // Transferências já lançadas (ou previstas) para cada conta, por mês.
  const transfersIn = new Map<string, number>();
  for (const r of known) {
    if (r.type !== 'TRANSFER' || !r.transferAccountId) continue;
    const key = `${r.transferAccountId}:${monthKey(r.occurredOn)}`;
    transfersIn.set(key, (transfersIn.get(key) ?? 0) + r.amountMinor);
  }

  const extraSpend = new Map<CurrencyCode, number>();
  const extraInvest = new Map<CurrencyCode, number>();
  const out: SimulatedMonth[] = [];
  for (let i = 0; i < months; i++) {
    const endDate = endOfMonthISO(toISODate(addMonths(base, i)));
    const month = monthKey(endDate);

    for (const currency of currencies) {
      const spent = spendingByCurrency.get(currency)!.get(month);
      const cats = new Set(
        input.budgets.filter((b) => b.currency === currency).map((b) => b.categoryId),
      );
      for (const categoryId of cats) {
        const row = limitFor(input.budgets, categoryId, currency, month);
        if (!row) continue;
        const limit = overrides.budgets?.get(row.id) ?? row.amountMinor;
        const extra = limit - (spent?.get(categoryId) ?? 0);
        if (extra > 0) add(extraSpend, currency, extra);
      }
    }

    for (const g of input.goals) {
      if (!g.accountId || !isInvestment({ type: accountType.get(g.accountId) })) continue;
      const planned = overrides.goals?.get(g.id) ?? g.monthlyContributionMinor ?? 0;
      const extra = planned - (transfersIn.get(`${g.accountId}:${month}`) ?? 0);
      if (extra > 0) add(extraInvest, g.currency, extra);
    }

    const balances = projectedBalances(input, endDate);
    const available = sumBy(balances, input.accounts, isAvailable);
    const invested = sumBy(balances, input.accounts, isInvestment);
    for (const [c, v] of extraSpend) add(available, c, -v);
    for (const [c, v] of extraInvest) {
      add(available, c, -v);
      add(invested, c, v);
    }
    out.push({ month, endDate, available, invested });
  }
  return out;
}

/**
 * Quanto dá para gastar por dia até o fim do mês: o disponível previsto no fim do mês (já com
 * faturas e aportes planejados) menos o separado em caixinhas, dividido pelos dias que faltam,
 * contando hoje.
 */
export function spendablePerDay(
  availableAtMonthEnd: number,
  reservedMinor: number,
  today: ISODate,
): { perDayMinor: number; days: number; poolMinor: number } {
  const days = Number(endOfMonthISO(today).slice(8)) - Number(today.slice(8)) + 1;
  const poolMinor = availableAtMonthEnd - reservedMinor;
  return { perDayMinor: Math.max(0, Math.floor(poolMinor / days)), days, poolMinor };
}
