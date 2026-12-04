import { addMonths, parseISO } from 'date-fns';
import {
  countsInCurrentBalance,
  isCreditCard,
  ledgerEffects,
  type LedgerRow,
  type TxType,
} from './balance';
import type { CurrencyCode } from './currency';
import { addDaysISO, endOfMonthISO, type ISODate, toISODate } from './dates';
import {
  cardInvoices,
  type CardRow,
  type Invoice,
  paymentAccountFor,
  pendingInvoicePayments,
  toCardConfig,
} from './invoice';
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

export type ProjectionAccount = {
  id: string;
  currency: string;
  openingBalanceMinor: number;
  type?: string;
  archived?: boolean;
  closingDay?: number | null;
  dueDay?: number | null;
  paymentAccountId?: string | null;
  invoicesSince?: string | null;
};

export type ProjectionInput = {
  accounts: ProjectionAccount[];
  ledger: LedgerRow[];
  rules: ProjectionRule[];
  existingOccurrenceKeys: ReadonlySet<string>;
  today: ISODate;
};

/**
 * Saldo previsto de cada conta na data `target`: saldo atual + lançamentos que ainda não
 * contam no saldo (previstos ou com data futura) até `target` + ocorrências calculadas das
 * recorrências entre amanhã e `target` + o pagamento de cada fatura de cartão ainda não paga
 * nem agendada, no vencimento, saindo da conta que paga o cartão.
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
  const virtual = virtualOccurrences(input.rules, from, target, input.existingOccurrenceKeys);
  for (const v of virtual) apply({ ...v, transferAccountId: null });

  const cards = input.accounts.filter(isCreditCard);
  if (cards.length === 0) return bal;
  const cardRows: CardRow[] = [
    ...input.ledger,
    ...virtual.map((v) => ({ ...v, transferAccountId: null, status: 'PROJECTED' as const })),
  ];
  for (const card of cards) {
    const payer = paymentAccountFor(card, input.accounts);
    if (!payer) continue;
    const invoices = cardInvoices(toCardConfig(card), cardRows, input.today);
    for (const p of pendingInvoicePayments(invoices, input.today)) {
      if (p.date > target) continue;
      apply({
        accountId: payer.id,
        transferAccountId: card.id,
        type: 'TRANSFER',
        amountMinor: p.amountMinor,
      });
    }
  }
  return bal;
}

/**
 * Faturas de um cartão com o que já foi lançado e as ocorrências futuras das recorrências no
 * cartão (assinaturas, por exemplo) até `horizon`.
 */
export function invoicesForCard(
  input: ProjectionInput,
  card: ProjectionAccount,
  horizon: ISODate,
): Invoice[] {
  const rules = input.rules.filter((r) => r.accountId === card.id);
  const virtual = virtualOccurrences(
    rules,
    addDaysISO(input.today, 1),
    horizon,
    input.existingOccurrenceKeys,
  ).map((v) => ({ ...v, transferAccountId: null, status: 'PROJECTED' as const }));
  return cardInvoices(toCardConfig(card), [...input.ledger, ...virtual], input.today);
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
  include: (a: ProjectionAccount) => boolean = () => true,
): { month: string; endDate: ISODate; totals: Map<CurrencyCode, number> }[] {
  const summed = input.accounts.filter(include);
  const out = [];
  const base = parseISO(input.today);
  for (let i = 0; i < months; i++) {
    const endDate = endOfMonthISO(toISODate(addMonths(base, i)));
    out.push({
      month: endDate.slice(0, 7),
      endDate,
      totals: sumByCurrency(projectedBalances(input, endDate), summed),
    });
  }
  return out;
}

/**
 * Saldo previsto de cada conta em cada dia de `today` até `to`, num percurso só. Cada dia dá o
 * mesmo que `projectedBalances` para aquela data.
 */
export function dailyProjection(
  input: ProjectionInput,
  to: ISODate,
): { date: ISODate; balances: Map<string, number> }[] {
  const start = projectedBalances(input, input.today);
  const from = addDaysISO(input.today, 1);
  if (to < from) return [{ date: input.today, balances: start }];

  // Movimentos por dia depois de hoje: lançamentos que ainda não contam, ocorrências das
  // recorrências e pagamentos de fatura pendentes.
  const byDay = new Map<ISODate, Parameters<typeof ledgerEffects>[0][]>();
  const push = (date: ISODate, r: Parameters<typeof ledgerEffects>[0]) =>
    byDay.set(date, [...(byDay.get(date) ?? []), r]);
  for (const r of input.ledger) {
    if (!countsInCurrentBalance(r, input.today) && r.occurredOn > input.today && r.occurredOn <= to)
      push(r.occurredOn, r);
  }
  const virtual = virtualOccurrences(input.rules, from, to, input.existingOccurrenceKeys);
  for (const v of virtual) push(v.occurredOn, { ...v, transferAccountId: null });
  const cardRows: CardRow[] = [
    ...input.ledger,
    ...virtual.map((v) => ({ ...v, transferAccountId: null, status: 'PROJECTED' as const })),
  ];
  for (const card of input.accounts.filter(isCreditCard)) {
    const payer = paymentAccountFor(card, input.accounts);
    if (!payer) continue;
    const invoices = cardInvoices(toCardConfig(card), cardRows, input.today);
    for (const p of pendingInvoicePayments(invoices, input.today)) {
      if (p.date > to) continue;
      push(p.date, {
        accountId: payer.id,
        transferAccountId: card.id,
        type: 'TRANSFER',
        amountMinor: p.amountMinor,
      });
    }
  }

  const out = [{ date: input.today, balances: new Map(start) }];
  const bal = new Map(start);
  for (let d = from; d <= to; d = addDaysISO(d, 1)) {
    for (const r of byDay.get(d) ?? []) {
      for (const e of ledgerEffects(r)) {
        if (bal.has(e.accountId)) bal.set(e.accountId, bal.get(e.accountId)! + e.delta);
      }
    }
    out.push({ date: d, balances: new Map(bal) });
  }
  return out;
}

/** Primeiro dia em que alguma das contas escolhidas fica negativa, com o saldo daquele dia. */
export function firstNegative(
  daily: readonly { date: ISODate; balances: Map<string, number> }[],
  accountIds: readonly string[],
): { accountId: string; date: ISODate; balanceMinor: number } | null {
  for (const day of daily) {
    for (const id of accountIds) {
      const v = day.balances.get(id);
      if (v !== undefined && v < 0) return { accountId: id, date: day.date, balanceMinor: v };
    }
  }
  return null;
}
