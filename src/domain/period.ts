import { addMonths, format, parseISO } from 'date-fns';
import { endOfMonthISO, type ISODate, startOfMonthISO, toISODate } from './dates';

export type PeriodMode = 'month' | 'all';
/** `ref` é qualquer data do mês de referência. */
export type Period = { mode: PeriodMode; ref: ISODate };

export const initialPeriod = (today: ISODate): Period => ({ mode: 'month', ref: today });

export function shiftPeriod(p: Period, deltaMonths: number): Period {
  return { ...p, ref: toISODate(addMonths(parseISO(p.ref), deltaMonths)) };
}

export function togglePeriodMode(p: Period): Period {
  return { ...p, mode: p.mode === 'month' ? 'all' : 'month' };
}

/** Intervalo de datas do período; null nas pontas quando é "tudo". */
export function periodRange(p: Period): { from: ISODate | null; to: ISODate | null } {
  if (p.mode === 'all') return { from: null, to: null };
  return { from: startOfMonthISO(p.ref), to: endOfMonthISO(p.ref) };
}

export function isInPeriod(occurredOn: ISODate, p: Period): boolean {
  const { from, to } = periodRange(p);
  return (!from || occurredOn >= from) && (!to || occurredOn <= to);
}

/** Rótulo do mês no idioma dado, com a primeira letra maiúscula (ex.: "Junho de 2026"). */
export function monthLabel(ref: ISODate, pattern: string, locale?: Parameters<typeof format>[2]) {
  const label = format(parseISO(ref), pattern, locale);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Agrupa linhas por dia, mantendo a ordem recebida. */
export function groupByDay<T extends { occurredOn: ISODate }>(rows: T[]) {
  const groups: { date: ISODate; rows: T[] }[] = [];
  for (const r of rows) {
    const last = groups[groups.length - 1];
    if (last && last.date === r.occurredOn) last.rows.push(r);
    else groups.push({ date: r.occurredOn, rows: [r] });
  }
  return groups;
}
