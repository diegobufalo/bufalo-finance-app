import { type ISODate, endOfMonthISO } from './dates';

/** Semanas do mês, de domingo a sábado; dias de fora do mês são null. */
export function monthGrid(month: string): (ISODate | null)[][] {
  const first = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1);
  const days = Number(endOfMonthISO(`${month}-01`).slice(8));
  const cells: (ISODate | null)[] = Array.from({ length: first.getDay() }, () => null);
  for (let d = 1; d <= days; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** Total de saídas de cada dia, numa moeda. */
export function expensesByDay(
  rows: readonly { occurredOn: ISODate; amountMinor: number; currency: string }[],
  currency: string,
): Map<ISODate, number> {
  const out = new Map<ISODate, number>();
  for (const r of rows) {
    if (r.currency !== currency) continue;
    out.set(r.occurredOn, (out.get(r.occurredOn) ?? 0) + r.amountMinor);
  }
  return out;
}

/** Intensidade de 0 (sem saída) a 4 (o maior dia do mês), proporcional ao maior total. */
export function intensity(totalMinor: number, maxMinor: number): 0 | 1 | 2 | 3 | 4 {
  if (totalMinor <= 0 || maxMinor <= 0) return 0;
  return Math.max(1, Math.ceil((totalMinor / maxMinor) * 4)) as 1 | 2 | 3 | 4;
}
