import type { CurrencyCode } from './currency';

/** Linha mínima do "razão" (ledger) necessária para calcular saldos. */
export type LedgerRow = {
  accountId: string;
  transferAccountId: string | null;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amountMinor: number;
};

type AccountSeed = { id: string; openingBalanceMinor: number };

/**
 * Calcula o saldo (em centavos) de cada conta: saldo inicial + entradas − saídas,
 * com transferências saindo da origem e entrando no destino. Considere apenas
 * transações CONFIRMED ao montar o ledger.
 */
export function computeBalances(
  accounts: AccountSeed[],
  ledger: LedgerRow[],
): Map<string, number> {
  const bal = new Map<string, number>();
  for (const a of accounts) bal.set(a.id, a.openingBalanceMinor);

  const add = (id: string | null, delta: number) => {
    if (!id) return;
    bal.set(id, (bal.get(id) ?? 0) + delta);
  };

  for (const r of ledger) {
    if (r.type === 'INCOME') add(r.accountId, r.amountMinor);
    else if (r.type === 'EXPENSE') add(r.accountId, -r.amountMinor);
    else {
      add(r.accountId, -r.amountMinor);
      add(r.transferAccountId, r.amountMinor);
    }
  }
  return bal;
}

/** Soma saldos por moeda (não há total único entre moedas diferentes). */
export function totalsByCurrency(
  accounts: { currency: string; balanceMinor: number }[],
): { currency: CurrencyCode; balanceMinor: number }[] {
  const map = new Map<CurrencyCode, number>();
  for (const a of accounts) {
    const cur = a.currency as CurrencyCode;
    map.set(cur, (map.get(cur) ?? 0) + a.balanceMinor);
  }
  return [...map.entries()].map(([currency, balanceMinor]) => ({ currency, balanceMinor }));
}
