import { addDays, addMonths, addWeeks, addYears, parseISO } from 'date-fns';
import { addDaysISO, type ISODate, toISODate } from './dates';
import { nameUUID } from './uuid-v3';

export type Frequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export type RuleSchedule = {
  frequency: Frequency;
  intervalCount: number;
  startDate: ISODate;
  endDate?: ISODate | null;
  /** Total de ocorrências; null = sem limite por contagem. */
  count?: number | null;
  /**
   * Ocorrências até esta data já foram resolvidas: gravadas como lançamento ou cobertas por
   * outra regra (depois de "esta e as próximas"). Na tabela é `last_generated_date`.
   */
  handledThrough?: ISODate | null;
};

export type Occurrence = { index: number; date: ISODate };

const STEP: Record<Frequency, (d: Date, n: number) => Date> = {
  DAILY: addDays,
  WEEKLY: addWeeks,
  MONTHLY: addMonths,
  YEARLY: addYears,
};

/** Trava contra regras diárias muito antigas ou janelas enormes. */
export const MAX_OCCURRENCES = 5000;

/**
 * Data da n-ésima ocorrência (n = 0 é o início), sempre calculada a partir da data inicial:
 * início + n × intervalo. Uma regra mensal no dia 31 cai no último dia dos meses curtos
 * e volta ao 31 nos meses que têm 31 dias; uma anual em 29/02 cai em 28/02 fora dos bissextos.
 */
export function occurrenceDate(rule: RuleSchedule, n: number): ISODate {
  const interval = Math.max(1, rule.intervalCount);
  return toISODate(STEP[rule.frequency](parseISO(rule.startDate), n * interval));
}

/**
 * Ocorrências com data entre `from` e `to` (inclusive), respeitando o fim por data e o fim
 * por número de vezes.
 */
export function occurrencesBetween(rule: RuleSchedule, from: ISODate, to: ISODate): Occurrence[] {
  const last = rule.endDate && rule.endDate < to ? rule.endDate : to;
  const limit = rule.count != null ? Math.min(rule.count, MAX_OCCURRENCES) : MAX_OCCURRENCES;
  const out: Occurrence[] = [];
  for (let n = firstIndexFrom(rule, from); n < limit; n++) {
    const date = occurrenceDate(rule, n);
    if (date > last) break;
    if (date >= from) out.push({ index: n, date });
  }
  return out;
}

/**
 * Primeiro índice cuja data pode ser >= `from`, estimado pela distância em dias para não
 * percorrer anos de ocorrências passadas. A estimativa fica sempre abaixo do índice real.
 */
function firstIndexFrom(rule: RuleSchedule, from: ISODate): number {
  if (from <= rule.startDate) return 0;
  const days = (parseISO(from).getTime() - parseISO(rule.startDate).getTime()) / 86_400_000;
  const interval = Math.max(1, rule.intervalCount);
  const perStep = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[rule.frequency] * interval;
  return Math.max(0, Math.floor(days / perStep) - 1);
}

/** Índice de uma data na regra, ou null se a data não for uma ocorrência dela. */
export function occurrenceIndex(rule: RuleSchedule, date: ISODate): number | null {
  const found = occurrencesBetween({ ...rule, endDate: null, count: null }, date, date)[0];
  if (!found) return null;
  if (rule.count != null && found.index >= rule.count) return null;
  if (rule.endDate && date > rule.endDate) return null;
  return found.index;
}

/**
 * Id do lançamento de uma ocorrência, derivado da regra e da data. App e servidor geram o
 * mesmo id para a mesma ocorrência, então gerar duas vezes nunca duplica.
 */
export function occurrenceId(ruleId: string, date: ISODate): string {
  return nameUUID(`${ruleId}:${date}`);
}

/** Chave de uma ocorrência (regra + data), igual à do índice único do banco. */
export function occurrenceKey(ruleId: string, date: ISODate): string {
  return `${ruleId}:${date}`;
}

/**
 * Divide uma regra numa ocorrência ("esta e as próximas"). A regra atual termina na véspera
 * (`endBefore`, null quando a ocorrência é a primeira e a regra inteira muda). A regra nova
 * mantém a data inicial e a contagem da original, para continuar no mesmo dia do mês e na
 * mesma numeração n/N, e trata como já resolvidas as ocorrências até `handledThrough`.
 */
export function splitRule(
  rule: RuleSchedule,
  date: ISODate,
): { endBefore: ISODate | null; handledThrough: ISODate } {
  const index = occurrenceIndex(rule, date) ?? 0;
  const dayBefore = addDaysISO(date, -1);
  const handled =
    rule.handledThrough && rule.handledThrough > dayBefore ? rule.handledThrough : dayBefore;
  return { endBefore: index === 0 ? null : dayBefore, handledThrough: handled };
}

/** Rótulo "n/N" de uma ocorrência quando a regra tem número de vezes. */
export function installmentLabel(rule: RuleSchedule, index: number): string | null {
  return rule.count != null ? `${index + 1}/${rule.count}` : null;
}
