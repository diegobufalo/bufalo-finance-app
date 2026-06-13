import {
  addMonths,
  endOfMonth,
  format,
  isWithinInterval,
  parseISO,
  startOfMonth,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';

export type PeriodMode = 'month' | 'all';
export type Period = { mode: PeriodMode; ref: Date };

export const initialPeriod = (): Period => ({ mode: 'month', ref: new Date() });

/** Rótulo do período (ex.: "Junho de 2026" ou "Tudo"). */
export function periodLabel(p: Period): string {
  if (p.mode === 'all') return 'Tudo';
  const label = format(p.ref, "MMMM 'de' yyyy", { locale: ptBR });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Avança/retrocede o mês de referência. */
export function shiftPeriod(p: Period, deltaMonths: number): Period {
  return { ...p, ref: addMonths(p.ref, deltaMonths) };
}

export function togglePeriodMode(p: Period): Period {
  return { ...p, mode: p.mode === 'month' ? 'all' : 'month' };
}

/** Indica se uma data ISO (yyyy-MM-dd) cai dentro do período selecionado. */
export function isInPeriod(occurredOnISO: string, p: Period): boolean {
  if (p.mode === 'all') return true;
  return isWithinInterval(parseISO(occurredOnISO), {
    start: startOfMonth(p.ref),
    end: endOfMonth(p.ref),
  });
}
