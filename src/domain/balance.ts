import type { CurrencyCode } from './currency';
import type { ISODate } from './dates';

export type TxType = 'INCOME' | 'EXPENSE' | 'TRANSFER';

export const ACCOUNT_TYPES = ['WALLET', 'BANK_CHECKING', 'BANK_CREDIT', 'INVESTMENT'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/**
 * Conta de corretora: guarda dinheiro investido. O saldo dela é o que foi aportado menos o
 * que foi resgatado, e fica fora do saldo disponível.
 */
export function isInvestment(a: { type?: string }): boolean {
  return a.type === 'INVESTMENT';
}

export function isCreditCard(a: { type?: string }): boolean {
  return a.type === 'BANK_CREDIT';
}

/**
 * Dinheiro disponível: carteiras e contas correntes. Compra no cartão só sai daqui quando a
 * fatura é paga, e corretora é dinheiro investido.
 */
export function isAvailable(a: { type?: string }): boolean {
  return !isCreditCard(a) && !isInvestment(a);
}
export type TxStatus = 'CONFIRMED' | 'PROJECTED';

/** Linha mínima de lançamento usada nos cálculos de saldo. */
export type LedgerRow = {
  accountId: string;
  transferAccountId: string | null;
  type: TxType;
  status: TxStatus;
  amountMinor: number;
  occurredOn: ISODate;
  /** Mês da fatura ('yyyy-MM') em lançamentos do cartão e pagamentos de fatura. */
  invoiceMonth?: string | null;
};

export type AccountSeed = { id: string; openingBalanceMinor: number };

/** Efeito de um lançamento no saldo de cada conta envolvida. */
export function ledgerEffects(
  r: Pick<LedgerRow, 'accountId' | 'transferAccountId' | 'type' | 'amountMinor'>,
) {
  if (r.type === 'INCOME') return [{ accountId: r.accountId, delta: r.amountMinor }];
  if (r.type === 'EXPENSE') return [{ accountId: r.accountId, delta: -r.amountMinor }];
  const out = [{ accountId: r.accountId, delta: -r.amountMinor }];
  if (r.transferAccountId) out.push({ accountId: r.transferAccountId, delta: r.amountMinor });
  return out;
}

/** Só lançamentos confirmados com data até hoje entram no saldo atual. */
export function countsInCurrentBalance(
  r: Pick<LedgerRow, 'status' | 'occurredOn'>,
  today: ISODate,
) {
  return r.status === 'CONFIRMED' && r.occurredOn <= today;
}

/**
 * Saldo atual de cada conta: saldo inicial + entradas − saídas − transferências enviadas
 * + transferências recebidas, contando só o que `countsInCurrentBalance` aceita.
 */
export function computeBalances(
  accounts: AccountSeed[],
  ledger: LedgerRow[],
  today: ISODate,
): Map<string, number> {
  const bal = new Map<string, number>();
  for (const a of accounts) bal.set(a.id, a.openingBalanceMinor);
  for (const r of ledger) {
    if (!countsInCurrentBalance(r, today)) continue;
    for (const e of ledgerEffects(r)) {
      if (bal.has(e.accountId)) bal.set(e.accountId, bal.get(e.accountId)! + e.delta);
    }
  }
  return bal;
}

/** Soma por moeda; o app nunca converte entre moedas. */
export function totalsByCurrency(
  items: { currency: string; balanceMinor: number }[],
): { currency: CurrencyCode; balanceMinor: number }[] {
  const map = new Map<CurrencyCode, number>();
  for (const a of items) {
    const cur = a.currency as CurrencyCode;
    map.set(cur, (map.get(cur) ?? 0) + a.balanceMinor);
  }
  return [...map.entries()].map(([currency, balanceMinor]) => ({ currency, balanceMinor }));
}

/** Entradas e saídas por moeda num intervalo de datas (transferências não entram). */
export function flowsByCurrency(
  rows: { type: TxType; amountMinor: number; currency: string; occurredOn: ISODate }[],
  from: ISODate | null,
  to: ISODate | null,
): Map<CurrencyCode, { income: number; expense: number }> {
  const map = new Map<CurrencyCode, { income: number; expense: number }>();
  for (const r of rows) {
    if (from && r.occurredOn < from) continue;
    if (to && r.occurredOn > to) continue;
    const cur = r.currency as CurrencyCode;
    const t = map.get(cur) ?? { income: 0, expense: 0 };
    if (r.type === 'INCOME') t.income += r.amountMinor;
    else if (r.type === 'EXPENSE') t.expense += r.amountMinor;
    else continue;
    map.set(cur, t);
  }
  return map;
}

export class TransferCurrencyError extends Error {
  constructor() {
    super('Transfers are only allowed between accounts with the same currency');
  }
}

/** Transferência só entre contas da mesma moeda (o app não converte valores). */
export function assertTransferAllowed(from: { currency: string }, to: { currency: string }) {
  if (from.currency !== to.currency) throw new TransferCurrencyError();
}

/** Status padrão ao salvar: data até hoje é confirmada, data futura fica prevista. */
export function defaultStatusFor(occurredOn: ISODate, today: ISODate): TxStatus {
  return occurredOn > today ? 'PROJECTED' : 'CONFIRMED';
}
