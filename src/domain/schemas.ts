import { z } from 'zod';
import { ASSET_KINDS } from './assets';
import { ACCOUNT_TYPES } from './balance';
import { CURRENCY_CODES } from './currency';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'invalid_date');
const currency = z.enum(CURRENCY_CODES as [string, ...string[]]);
const day = z.number().int().min(1).max(31);

/**
 * Validação dos formulários. As mensagens são chaves de tradução (`errors.<chave>`),
 * resolvidas pela tela.
 */
export const transactionSchema = z
  .object({
    type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']),
    accountId: z.string().min(1, 'account_required'),
    transferAccountId: z.string().nullable().optional(),
    categoryId: z.string().nullable().optional(),
    amountMinor: z.number().int().positive('amount_required'),
    currency,
    description: z.string().max(200).nullable().optional(),
    occurredOn: isoDate,
    status: z.enum(['CONFIRMED', 'PROJECTED']),
  })
  .refine((t) => t.type !== 'TRANSFER' || !!t.transferAccountId, {
    message: 'destination_required',
    path: ['transferAccountId'],
  })
  .refine((t) => t.type !== 'TRANSFER' || t.transferAccountId !== t.accountId, {
    message: 'same_account',
    path: ['transferAccountId'],
  });

export const accountSchema = z
  .object({
    name: z.string().trim().min(1, 'name_required').max(60),
    type: z.enum(ACCOUNT_TYPES),
    currency,
    color: z.string().nullable().optional(),
    icon: z.string().nullable().optional(),
    openingBalanceMinor: z.number().int(),
    creditLimitMinor: z.number().int().nonnegative().nullable().optional(),
    closingDay: day.nullable().optional(),
    dueDay: day.nullable().optional(),
    paymentAccountId: z.string().nullable().optional(),
  })
  .refine((a) => a.type !== 'BANK_CREDIT' || (!!a.closingDay && !!a.dueDay), {
    message: 'card_days_required',
    path: ['closingDay'],
  });

export const assetSchema = z.object({
  name: z.string().trim().min(1, 'name_required').max(60),
  kind: z.enum(ASSET_KINDS),
  currency,
  color: z.string().nullable().optional(),
  icon: z.string().nullable().optional(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'name_required').max(40),
  kind: z.enum(['INCOME', 'EXPENSE']),
  color: z.string().nullable().optional(),
  icon: z.string().nullable().optional(),
});

export const recurrenceSchema = z
  .object({
    type: z.enum(['INCOME', 'EXPENSE']),
    accountId: z.string().min(1, 'account_required'),
    categoryId: z.string().nullable().optional(),
    description: z.string().max(200).nullable().optional(),
    amountMinor: z.number().int().positive('amount_required'),
    currency,
    frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']),
    intervalCount: z.number().int().min(1, 'interval_invalid').max(366),
    startDate: isoDate,
    endDate: isoDate.nullable().optional(),
    count: z.number().int().min(1, 'count_invalid').max(1000).nullable().optional(),
    autoConfirm: z.boolean().optional(),
  })
  .refine((r) => !r.endDate || r.endDate >= r.startDate, {
    message: 'end_before_start',
    path: ['endDate'],
  });

export type TransactionValues = z.infer<typeof transactionSchema>;
export type AccountValues = z.infer<typeof accountSchema>;
export type CategoryValues = z.infer<typeof categorySchema>;
export type RecurrenceValues = z.infer<typeof recurrenceSchema>;

/** Primeiro erro de validação como chave de tradução, ou null se válido. */
export function firstError(result: { success: boolean; error?: z.ZodError }): string | null {
  if (result.success || !result.error) return null;
  return result.error.issues[0]?.message ?? 'invalid';
}
