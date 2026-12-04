import { addMonths, parseISO } from 'date-fns';
import { countsInCurrentBalance, ledgerEffects, type LedgerRow, type TxType } from './balance';
import type { CurrencyCode } from './currency';
import { addDaysISO, endOfMonthISO, type ISODate, toISODate } from './dates';
import {
  installmentLabel,
  occurrenceId,
  occurrenceKey,
  occurrencesBetween,
  type RuleSchedule,
} from './recurrence';

export type ProjectionRule = RuleSchedule & {
  id: string;
  accountId: string;
  categoryId: string | null;
  type: Exclude<TxType, 'TRANSFER'>;
  amountMinor: number;
  currency: string;
  description: string | null;
};

/** Ocorrência calculada de uma regra, ainda sem lançamento gravado. */
export type VirtualOccurrence = {
  id: string;
  ruleId: string;
  index: number;
  accountId: string;
  categoryId: string | null;
  type: Exclude<TxType, 'TRANSFER'>;
  amountMinor: number;
  currency: string;
  description: string | null;
  occurredOn: ISODate;
  label: string | null;
};

/**
 * Ocorrências das regras entre `from` e `to` que ainda não têm lançamento gravado.
 * `existingKeys` traz as chaves (`occurrenceKey`) das ocorrências já gravadas, inclusive as
 * excluídas: uma ocorrência excluída com "só esta" fica gravada como excluída e é pulada aqui.
 */
export function virtualOccurrences(
  rules: ProjectionRule[],
  from: ISODate,
  to: ISODate,
  existingKeys: ReadonlySet<string>,
): VirtualOccurrence[] {
  const out: VirtualOccurrence[] = [];
  if (to < from) return out;
  for (const rule of rules) {
    const start =
      rule.handledThrough && rule.handledThrough >= from
        ? addDaysISO(rule.handledThrough, 1)
        : from;
    for (const occ of occurrencesBetween(rule, start, to)) {
      if (existingKeys.has(occurrenceKey(rule.id, occ.date))) continue;
      out.push({
        id: occurrenceId(rule.id, occ.date),
        ruleId: rule.id,
        index: occ.index,
        accountId: rule.accountId,
        categoryId: rule.categoryId,
        type: rule.type,
        amountMinor: rule.amountMinor,
        currency: rule.currency,
        description: rule.description,
        occurredOn: occ.date,
        label: installmentLabel(rule, occ.index),
      });
    }
  }
  return out.sort((a, b) => a.occurredOn.localeCompare(b.occurredOn));
}

export type ProjectionInput = {
  accounts: { id: string; currency: string; openingBalanceMinor: number }[];
  ledger: LedgerRow[];
  rules: ProjectionRule[];
  existingOccurrenceKeys: ReadonlySet<string>;
  today: ISODate;
};

/**
 * Saldo previsto de cada conta na data `target`: saldo atual + lançamentos que ainda não
 * contam no saldo (previstos ou com data futura) até `target` + ocorrências calculadas das
 * recorrências entre amanhã e `target`.
 */
export function projectedBalances(input: ProjectionInput, target: ISODate): Map<string, number> {
  const bal = new Map<string, number>();
  for (const a of input.accounts) bal.set(a.id, a.openingBalanceMinor);
  const apply = (r: Parameters<typeof ledgerEffects>[0]) => {
    for (const e of ledgerEffects(r)) {
      if (bal.has(e.accountId)) bal.set(e.accountId, bal.get(e.accountId)! + e.delta);
    }
  };
  for (const r of input.ledger) {
    if (countsInCurrentBalance(r, input.today) || r.occurredOn <= target) apply(r);
  }
  const from = addDaysISO(input.today, 1);
  for (const v of virtualOccurrences(input.rules, from, target, input.existingOccurrenceKeys)) {
    apply({ ...v, transferAccountId: null });
  }
  return bal;
}

/** Soma por moeda de um mapa de saldos por conta. */
export function sumByCurrency(
  balances: Map<string, number>,
  accounts: { id: string; currency: string }[],
): Map<CurrencyCode, number> {
  const out = new Map<CurrencyCode, number>();
  for (const a of accounts) {
    const v = balances.get(a.id);
    if (v === undefined) continue;
    const cur = a.currency as CurrencyCode;
    out.set(cur, (out.get(cur) ?? 0) + v);
  }
  return out;
}

/** Saldo previsto por moeda no fim de cada um dos próximos `months` meses (o atual incluso). */
export function monthlyProjection(
  input: ProjectionInput,
  months: number,
): { month: string; endDate: ISODate; totals: Map<CurrencyCode, number> }[] {
  const out = [];
  const base = parseISO(input.today);
  for (let i = 0; i < months; i++) {
    const endDate = endOfMonthISO(toISODate(addMonths(base, i)));
    out.push({
      month: endDate.slice(0, 7),
      endDate,
      totals: sumByCurrency(projectedBalances(input, endDate), input.accounts),
    });
  }
  return out;
}
