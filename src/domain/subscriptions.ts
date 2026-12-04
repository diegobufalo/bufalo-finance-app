import { addMonths, addYears, differenceInCalendarDays, parseISO } from 'date-fns';
import { type ISODate, toISODate } from './dates';
import type { Frequency } from './recurrence';

export type SubscriptionRow = {
  accountId: string;
  categoryId: string | null;
  amountMinor: number;
  currency: string;
  description: string | null;
  occurredOn: ISODate;
};

export type DetectedSubscription = {
  key: string;
  description: string;
  accountId: string;
  categoryId: string | null;
  currency: string;
  /** Valor da última cobrança. */
  amountMinor: number;
  frequency: 'MONTHLY' | 'YEARLY';
  count: number;
  lastOn: ISODate;
  nextOn: ISODate;
};

/** Descrição sem acentos, números, pontuação e espaços repetidos, em minúsculas. */
export function normalizeDescription(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trim();
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const PERIODS = [
  { frequency: 'MONTHLY' as const, min: 26, max: 35, stale: 45 },
  { frequency: 'YEARLY' as const, min: 350, max: 380, stale: 400 },
];

/**
 * Saídas que parecem assinatura: mesma descrição (normalizada) e moeda, valor parecido (até
 * 5% da mediana), pelo menos 3 vezes, com intervalo mensal ou anual, e cobrada recentemente.
 * Ficam de fora as descrições que já têm recorrência e lançamentos que vieram de uma.
 */
export function detectSubscriptions(
  rows: readonly (SubscriptionRow & { recurrenceId?: string | null })[],
  ruleDescriptions: readonly (string | null)[],
  today: ISODate,
): DetectedSubscription[] {
  const known = new Set(ruleDescriptions.filter(Boolean).map((d) => normalizeDescription(d!)));
  const groups = new Map<string, SubscriptionRow[]>();
  for (const r of rows) {
    if (r.recurrenceId || !r.description || r.occurredOn > today) continue;
    const name = normalizeDescription(r.description);
    if (!name || known.has(name)) continue;
    const key = `${r.currency}:${name}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }

  const out: DetectedSubscription[] = [];
  for (const [key, all] of groups) {
    const mid = median(all.map((r) => r.amountMinor));
    const list = all
      .filter((r) => Math.abs(r.amountMinor - mid) <= mid * 0.05)
      .sort((a, b) => a.occurredOn.localeCompare(b.occurredOn));
    if (list.length < 3) continue;
    const gaps = list
      .slice(1)
      .map((r, i) =>
        differenceInCalendarDays(parseISO(r.occurredOn), parseISO(list[i].occurredOn)),
      );
    const gap = median(gaps);
    const period = PERIODS.find((p) => gap >= p.min && gap <= p.max);
    if (!period) continue;
    const last = list[list.length - 1];
    if (differenceInCalendarDays(parseISO(today), parseISO(last.occurredOn)) > period.stale)
      continue;
    const step = period.frequency === 'MONTHLY' ? addMonths : addYears;
    out.push({
      key,
      description: last.description!,
      accountId: last.accountId,
      categoryId: last.categoryId,
      currency: last.currency,
      amountMinor: last.amountMinor,
      frequency: period.frequency,
      count: list.length,
      lastOn: last.occurredOn,
      nextOn: toISODate(step(parseISO(last.occurredOn), 1)),
    });
  }
  return out.sort((a, b) => yearlyCost(b) - yearlyCost(a));
}

const PER_YEAR: Record<Frequency, number> = { DAILY: 365, WEEKLY: 52, MONTHLY: 12, YEARLY: 1 };

/** Custo de um ano de uma cobrança periódica. */
export function yearlyCost(r: {
  amountMinor: number;
  frequency: Frequency;
  intervalCount?: number;
}): number {
  return Math.round((r.amountMinor * PER_YEAR[r.frequency]) / (r.intervalCount ?? 1));
}
