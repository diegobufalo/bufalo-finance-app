import { and, eq, isNull } from 'drizzle-orm';
import { addDays, addMonths, addWeeks, addYears, format, parseISO } from 'date-fns';
import { db } from './client';
import { insertGeneratedTransactions, markRecurrenceGenerated } from './mutations';
import { recurrenceRules, type RecurrenceRule } from './schema';

const STEP: Record<RecurrenceRule['frequency'], (d: Date, n: number) => Date> = {
  DAILY: addDays,
  WEEKLY: addWeeks,
  MONTHLY: addMonths,
  YEARLY: addYears,
};

const MAX_OCCURRENCES = 1000; // trava de segurança contra regras antigas/diárias

/**
 * Datas (ISO) que uma regra deve gerar até `until`, pulando o que já foi gerado.
 * Ancora no `startDate` e avança por `intervalCount` a cada passo da frequência.
 */
export function generateDates(rule: RecurrenceRule, until: Date): string[] {
  const step = STEP[rule.frequency];
  const last = rule.lastGeneratedDate ? parseISO(rule.lastGeneratedDate) : null;
  const end = rule.endDate ? parseISO(rule.endDate) : null;
  const limit = end && end < until ? end : until;

  const dates: string[] = [];
  let cursor = parseISO(rule.startDate);
  let guard = 0;
  while (cursor <= limit && guard < MAX_OCCURRENCES) {
    if (!last || cursor > last) dates.push(format(cursor, 'yyyy-MM-dd'));
    cursor = step(cursor, Math.max(1, rule.intervalCount));
    guard += 1;
  }
  return dates;
}

/**
 * Materializa as recorrências ativas: cria as transações realizadas (até hoje)
 * e atualiza `lastGeneratedDate`. Idempotente entre execuções.
 */
export async function materializeRecurrences(): Promise<void> {
  const until = new Date();
  const rules = await db
    .select()
    .from(recurrenceRules)
    .where(and(isNull(recurrenceRules.deletedAt), eq(recurrenceRules.active, true)));

  for (const rule of rules) {
    const dates = generateDates(rule, until);
    if (dates.length === 0) continue;
    await insertGeneratedTransactions(
      dates.map((occurredOn) => ({
        recurrenceId: rule.id,
        accountId: rule.accountId,
        categoryId: rule.categoryId ?? null,
        type: rule.type,
        amountMinor: rule.amountMinor,
        currency: rule.currency,
        description: rule.description ?? null,
        occurredOn,
      })),
    );
    await markRecurrenceGenerated(rule.id, dates[dates.length - 1]);
  }
}
