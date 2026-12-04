import { z } from 'zod';
import { ASSET_KINDS } from './assets';
import { ACCOUNT_TYPES } from './balance';
import { GOAL_KINDS } from './goals';

/**
 * Formato do arquivo de backup: um JSON com a versão do formato e todas as linhas de cada
 * tabela, inclusive as excluídas (para que uma futura sincronização enxergue as exclusões).
 * Datas de auditoria vão em milissegundos.
 */
export const BACKUP_FORMAT = 'bufalo-finance-backup';
export const BACKUP_VERSION = 3;

const audit = {
  id: z.string().min(1),
  createdAt: z.number(),
  updatedAt: z.number(),
  deletedAt: z.number().nullable(),
};

const accountRow = z.object({
  ...audit,
  name: z.string(),
  type: z.enum(ACCOUNT_TYPES),
  currency: z.string(),
  color: z.string().nullable(),
  icon: z.string().nullable(),
  openingBalanceMinor: z.number().int(),
  creditLimitMinor: z.number().int().nullable(),
  closingDay: z.number().int().nullable(),
  dueDay: z.number().int().nullable(),
  paymentAccountId: z.string().nullable().default(null),
  invoicesSince: z.string().nullable().default(null),
  archived: z.boolean(),
});

const categoryRow = z.object({
  ...audit,
  name: z.string(),
  kind: z.enum(['INCOME', 'EXPENSE']),
  parentId: z.string().nullable(),
  color: z.string().nullable(),
  icon: z.string().nullable(),
  isDefault: z.boolean(),
});

const ruleRow = z.object({
  ...audit,
  accountId: z.string(),
  categoryId: z.string().nullable(),
  type: z.enum(['INCOME', 'EXPENSE']),
  description: z.string().nullable(),
  amountMinor: z.number().int(),
  currency: z.string(),
  frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']),
  intervalCount: z.number().int(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  count: z.number().int().nullable(),
  lastGeneratedDate: z.string().nullable(),
  active: z.boolean(),
  // Backups anteriores a esta opção não têm o campo.
  autoConfirm: z.boolean().default(false),
  assetId: z.string().nullable().default(null),
});

const transactionRow = z.object({
  ...audit,
  accountId: z.string(),
  transferAccountId: z.string().nullable(),
  categoryId: z.string().nullable(),
  recurrenceId: z.string().nullable(),
  occurrenceDate: z.string().nullable(),
  type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']),
  status: z.enum(['CONFIRMED', 'PROJECTED']),
  source: z.enum(['MANUAL', 'OPEN_FINANCE']),
  amountMinor: z.number().int(),
  currency: z.string(),
  description: z.string().nullable(),
  occurredOn: z.string(),
  externalId: z.string().nullable(),
  invoiceMonth: z.string().nullable().default(null),
  installmentGroupId: z.string().nullable().default(null),
  installmentIndex: z.number().int().nullable().default(null),
  installmentCount: z.number().int().nullable().default(null),
  assetId: z.string().nullable().default(null),
});

const assetRow = z.object({
  ...audit,
  name: z.string(),
  kind: z.enum(ASSET_KINDS),
  currency: z.string(),
  color: z.string().nullable(),
  icon: z.string().nullable(),
  archived: z.boolean(),
});

const budgetRow = z.object({
  ...audit,
  categoryId: z.string(),
  currency: z.string(),
  amountMinor: z.number().int(),
  month: z.string().nullable(),
  startMonth: z.string(),
  rollover: z.boolean(),
});

const goalRow = z.object({
  ...audit,
  name: z.string(),
  kind: z.enum(GOAL_KINDS),
  accountId: z.string().nullable(),
  sourceAccountId: z.string().nullable(),
  currency: z.string(),
  monthlyContributionMinor: z.number().int().nullable(),
  targetMinor: z.number().int().nullable(),
  targetDate: z.string().nullable(),
  emergencyMonths: z.number().int().nullable(),
  archived: z.boolean(),
});

const goalMovementRow = z.object({
  ...audit,
  goalId: z.string(),
  amountMinor: z.number().int(),
  occurredOn: z.string(),
});

const valuationRow = z.object({
  ...audit,
  assetId: z.string(),
  valueMinor: z.number().int(),
  valuedOn: z.string(),
});

const splitRow = z.object({
  ...audit,
  transactionId: z.string(),
  categoryId: z.string(),
  amountMinor: z.number().int(),
});

// A versão 1 não tem as tabelas mais novas; elas entram vazias.
export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.union([z.literal(1), z.literal(2), z.literal(BACKUP_VERSION)]),
  exportedAt: z.string(),
  data: z.object({
    accounts: z.array(accountRow),
    categories: z.array(categoryRow),
    recurrenceRules: z.array(ruleRow),
    transactions: z.array(transactionRow),
    transactionSplits: z.array(splitRow).default([]),
    assets: z.array(assetRow).default([]),
    assetValuations: z.array(valuationRow).default([]),
    budgets: z.array(budgetRow).default([]),
    goals: z.array(goalRow).default([]),
    goalMovements: z.array(goalMovementRow).default([]),
  }),
});

export type Backup = z.infer<typeof backupSchema>;
export type BackupData = Backup['data'];

export function buildBackup(data: BackupData, now: Date = new Date()): Backup {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

export class BackupFormatError extends Error {}

/** Lê e valida um arquivo de backup; lança `BackupFormatError` se não for válido. */
export function parseBackup(json: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new BackupFormatError('invalid_json');
  }
  const result = backupSchema.safeParse(raw);
  if (!result.success) throw new BackupFormatError('invalid_backup');
  return result.data;
}

/** Campo CSV com aspas quando precisa (vírgula, aspas ou quebra de linha). */
function csvField(v: string | number | null): string {
  if (v === null) return '';
  const s = String(v);
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export type CsvTransaction = {
  occurredOn: string;
  type: string;
  status: string;
  amountMinor: number;
  currency: string;
  account: string;
  destination: string | null;
  category: string | null;
  description: string | null;
};

/** CSV dos lançamentos, com valor em unidades decimais com ponto (ex.: 12.34). */
export function transactionsToCsv(rows: CsvTransaction[], headers: string[]): string {
  const lines = [headers.map(csvField).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.occurredOn,
        r.type,
        r.status,
        (r.amountMinor / 100).toFixed(2),
        r.currency,
        r.account,
        r.destination,
        r.category,
        r.description,
      ]
        .map(csvField)
        .join(','),
    );
  }
  return lines.join('\n') + '\n';
}
