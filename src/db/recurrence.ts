import { and, eq, isNull } from 'drizzle-orm';
import { addDaysISO, type ISODate, todayISO } from '@/domain/dates';
import { installmentLabel, occurrenceId, occurrencesBetween } from '@/domain/recurrence';
import { db } from './client';
import { type RecurrenceRule, recurrenceRules, transactions } from './schema';

/** Descrição gravada no lançamento de uma ocorrência, com "n/N" quando a regra tem contagem. */
export function occurrenceDescription(rule: RecurrenceRule, index: number): string | null {
  const label = installmentLabel(rule, index);
  if (!label) return rule.description ?? null;
  return rule.description ? `${rule.description} (${label})` : label;
}

/**
 * Grava toda ocorrência de regra ativa com data até `today` que ainda não foi gravada. Entra
 * como prevista (PROJECTED), e o saldo só muda quando o usuário confirma ("Pagar" ou
 * "Recebi"); em regra com `autoConfirm` já entra confirmada.
 *
 * Tudo roda numa única transação do banco, e cada lançamento usa o id derivado de regra +
 * data com o índice único (recurrence_id, occurrence_date): rodar de novo, ou ser
 * interrompido no meio, nunca duplica lançamentos.
 */
export function materializeRecurrences(today: ISODate = todayISO()): void {
  db.transaction((tx) => {
    const rules = tx
      .select()
      .from(recurrenceRules)
      .where(and(isNull(recurrenceRules.deletedAt), eq(recurrenceRules.active, true)))
      .all();

    const now = new Date();
    for (const rule of rules) {
      const from = rule.lastGeneratedDate ? addDaysISO(rule.lastGeneratedDate, 1) : rule.startDate;
      if (from > today) continue;
      for (const occ of occurrencesBetween(rule, from, today)) {
        tx.insert(transactions)
          .values({
            id: occurrenceId(rule.id, occ.date),
            recurrenceId: rule.id,
            occurrenceDate: occ.date,
            accountId: rule.accountId,
            categoryId: rule.categoryId,
            type: rule.type,
            status: rule.autoConfirm ? 'CONFIRMED' : 'PROJECTED',
            amountMinor: rule.amountMinor,
            currency: rule.currency,
            description: occurrenceDescription(rule, occ.index),
            occurredOn: occ.date,
            assetId: rule.assetId,
          })
          .onConflictDoNothing()
          .run();
      }
      tx.update(recurrenceRules)
        .set({ lastGeneratedDate: today, updatedAt: now })
        .where(eq(recurrenceRules.id, rule.id))
        .run();
    }
  });
}
