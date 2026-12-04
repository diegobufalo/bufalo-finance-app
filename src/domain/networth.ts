import { addMonths, parseISO } from 'date-fns';
import { type AssetKind, type Valuation, valueOn } from './assets';
import { computeBalances, isCreditCard, isInvestment, type LedgerRow } from './balance';
import { endOfMonthISO, type ISODate, monthKey, toISODate } from './dates';

export type NetWorthAccount = {
  id: string;
  type: string;
  currency: string;
  openingBalanceMinor: number;
};

export type NetWorthAsset = {
  kind: AssetKind;
  currency: string;
  valuations: readonly Valuation[];
};

export type NetWorthRow = LedgerRow & { installmentIndex?: number | null };

export type NetWorthPoint = {
  month: string;
  date: ISODate;
  /** Carteiras e contas correntes. */
  cashMinor: number;
  /** Corretoras. */
  investedMinor: number;
  /** Patrimônios pelo valor vigente na data, por tipo. */
  assetsMinor: Record<AssetKind, number>;
  /** Dívida de cartão: faturas em aberto e parcelas futuras de compras já feitas (positivo). */
  debtMinor: number;
  totalMinor: number;
};

/**
 * Parcela de cartão com data depois de `date` cuja compra foi feita até `date`. A parcela N
 * fica N-1 meses depois da compra.
 */
function isFutureInstallment(r: NetWorthRow, date: ISODate): boolean {
  if (!r.installmentIndex || r.occurredOn <= date || r.status !== 'CONFIRMED') return false;
  const purchase = toISODate(addMonths(parseISO(r.occurredOn), -(r.installmentIndex - 1)));
  return purchase <= date;
}

/** Patrimônio líquido numa data, numa moeda. */
export function netWorthOn(
  accounts: readonly NetWorthAccount[],
  ledger: readonly NetWorthRow[],
  assets: readonly NetWorthAsset[],
  currency: string,
  date: ISODate,
): Omit<NetWorthPoint, 'month'> {
  const mine = accounts.filter((a) => a.currency === currency);
  const balances = computeBalances(mine, [...ledger], date);
  let cashMinor = 0;
  let investedMinor = 0;
  let debtMinor = 0;
  for (const a of mine) {
    const v = balances.get(a.id) ?? 0;
    if (isInvestment(a)) investedMinor += v;
    else if (isCreditCard(a)) debtMinor -= v;
    else cashMinor += v;
  }
  const cards = new Set(mine.filter(isCreditCard).map((a) => a.id));
  for (const r of ledger) {
    if (cards.has(r.accountId) && r.type === 'EXPENSE' && isFutureInstallment(r, date))
      debtMinor += r.amountMinor;
  }
  const assetsMinor: Record<AssetKind, number> = { PROPERTY: 0, VEHICLE: 0, OTHER: 0 };
  for (const a of assets) {
    if (a.currency !== currency) continue;
    assetsMinor[a.kind] += valueOn(a.valuations, date)?.valueMinor ?? 0;
  }
  const assetsTotal = assetsMinor.PROPERTY + assetsMinor.VEHICLE + assetsMinor.OTHER;
  return {
    date,
    cashMinor,
    investedMinor,
    assetsMinor,
    debtMinor,
    totalMinor: cashMinor + investedMinor + assetsTotal - debtMinor,
  };
}

/** Patrimônio líquido no fim de cada um dos últimos `months` meses; o mês atual vai até hoje. */
export function netWorthHistory(
  accounts: readonly NetWorthAccount[],
  ledger: readonly NetWorthRow[],
  assets: readonly NetWorthAsset[],
  currency: string,
  today: ISODate,
  months = 12,
): NetWorthPoint[] {
  return Array.from({ length: months }, (_, i) => {
    const end = endOfMonthISO(toISODate(addMonths(parseISO(today), i - months + 1)));
    const date = end > today ? today : end;
    return { month: monthKey(date), ...netWorthOn(accounts, ledger, assets, currency, date) };
  });
}
