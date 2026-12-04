import { addDays, format, parseISO } from 'date-fns';

/**
 * Datas de lançamento são datas locais sem hora ('yyyy-MM-dd'): não mudam de dia quando o
 * aparelho troca de fuso. Strings nesse formato se comparam corretamente como texto, e as
 * funções abaixo contam com isso.
 */
export type ISODate = string;

export function toISODate(d: Date): ISODate {
  return format(d, 'yyyy-MM-dd');
}

export function fromISODate(iso: ISODate): Date {
  return parseISO(iso);
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now);
}

export function addDaysISO(iso: ISODate, days: number): ISODate {
  return toISODate(addDays(parseISO(iso), days));
}

export function isFuture(iso: ISODate, today: ISODate = todayISO()): boolean {
  return iso > today;
}

/** Último dia do mês de `iso`. */
export function endOfMonthISO(iso: ISODate): ISODate {
  const d = parseISO(iso);
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

/** Primeiro dia do mês de `iso`. */
export function startOfMonthISO(iso: ISODate): ISODate {
  return `${iso.slice(0, 7)}-01`;
}

/** Chave 'yyyy-MM' do mês de `iso`. */
export function monthKey(iso: ISODate): string {
  return iso.slice(0, 7);
}
