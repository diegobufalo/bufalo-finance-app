import { netWorthHistory, netWorthOn, type NetWorthRow } from '../networth';

const accounts = [
  { id: 'chk', type: 'BANK_CHECKING', currency: 'BRL', openingBalanceMinor: 1000 },
  { id: 'broker', type: 'INVESTMENT', currency: 'BRL', openingBalanceMinor: 5000 },
  { id: 'card', type: 'BANK_CREDIT', currency: 'BRL', openingBalanceMinor: -200 },
  { id: 'usd', type: 'WALLET', currency: 'USD', openingBalanceMinor: 99 },
];

const row = (r: Partial<NetWorthRow>): NetWorthRow => ({
  accountId: 'chk',
  transferAccountId: null,
  type: 'EXPENSE',
  status: 'CONFIRMED',
  amountMinor: 100,
  occurredOn: '2026-05-10',
  ...r,
});

// Compra de 300 em 3 vezes no dia 2026-05-10.
const installments = [1, 2, 3].map((i) =>
  row({
    accountId: 'card',
    occurredOn: `2026-0${4 + i}-10`,
    installmentIndex: i,
  }),
);

const assets = [
  {
    kind: 'VEHICLE' as const,
    currency: 'BRL',
    valuations: [
      { valueMinor: 40000, valuedOn: '2026-01-01' },
      { valueMinor: 38000, valuedOn: '2026-06-01' },
    ],
  },
  {
    kind: 'PROPERTY' as const,
    currency: 'USD',
    valuations: [{ valueMinor: 1, valuedOn: '2026-01-01' }],
  },
];

describe('patrimônio líquido', () => {
  it('soma dinheiro, investido e patrimônios, menos a dívida do cartão', () => {
    const ledger = [row({ amountMinor: 300 }), ...installments];
    const p = netWorthOn(accounts, ledger, assets, 'BRL', '2026-05-31');
    // Cartão: 200 de antes + parcela de maio na fatura + duas parcelas futuras.
    expect(p).toEqual({
      date: '2026-05-31',
      cashMinor: 700,
      investedMinor: 5000,
      assetsMinor: { PROPERTY: 0, VEHICLE: 40000, OTHER: 0 },
      debtMinor: 200 + 300,
      totalMinor: 700 + 5000 + 40000 - 500,
    });
  });

  it('parcelas de compra feita depois da data não contam', () => {
    expect(netWorthOn(accounts, installments, [], 'BRL', '2026-05-09').debtMinor).toBe(200);
  });

  it('histórico usa o valor do bem vigente em cada mês e para hoje no mês atual', () => {
    const h = netWorthHistory(accounts, installments, assets, 'BRL', '2026-06-15', 3);
    expect(h.map((p) => [p.month, p.date, p.assetsMinor.VEHICLE, p.debtMinor])).toEqual([
      ['2026-04', '2026-04-30', 40000, 200],
      ['2026-05', '2026-05-31', 40000, 500],
      ['2026-06', '2026-06-15', 38000, 500],
    ]);
  });
});
