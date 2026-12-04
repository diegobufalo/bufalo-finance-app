import {
  assertTransferAllowed,
  computeBalances,
  defaultStatusFor,
  flowsByCurrency,
  isInvestment,
  type LedgerRow,
  totalsByCurrency,
  TransferCurrencyError,
} from '../balance';

const TODAY = '2026-06-15';
const row = (r: Partial<LedgerRow>): LedgerRow => ({
  accountId: 'a',
  transferAccountId: null,
  type: 'EXPENSE',
  status: 'CONFIRMED',
  amountMinor: 100,
  occurredOn: TODAY,
  ...r,
});

describe('computeBalances', () => {
  const accounts = [
    { id: 'a', openingBalanceMinor: 1000 },
    { id: 'b', openingBalanceMinor: 0 },
  ];

  it('soma entradas, subtrai saídas e move transferências', () => {
    const bal = computeBalances(
      accounts,
      [
        row({ type: 'INCOME', amountMinor: 500 }),
        row({ type: 'EXPENSE', amountMinor: 200 }),
        row({ type: 'TRANSFER', amountMinor: 300, transferAccountId: 'b' }),
      ],
      TODAY,
    );
    expect(bal.get('a')).toBe(1000);
    expect(bal.get('b')).toBe(300);
  });

  it('ignora previstos', () => {
    const bal = computeBalances(accounts, [row({ status: 'PROJECTED' })], TODAY);
    expect(bal.get('a')).toBe(1000);
  });

  it('não conta lançamento confirmado com data futura antes da hora', () => {
    const bal = computeBalances(accounts, [row({ occurredOn: '2026-06-16' })], TODAY);
    expect(bal.get('a')).toBe(1000);
    const later = computeBalances(accounts, [row({ occurredOn: '2026-06-16' })], '2026-06-16');
    expect(later.get('a')).toBe(900);
  });

  it('ignora lançamentos de contas fora da lista (arquivadas)', () => {
    const bal = computeBalances(accounts, [row({ accountId: 'x' })], TODAY);
    expect([...bal.keys()]).toEqual(['a', 'b']);
  });
});

describe('totalsByCurrency e flowsByCurrency', () => {
  it('separa por moeda', () => {
    expect(
      totalsByCurrency([
        { currency: 'BRL', balanceMinor: 10 },
        { currency: 'USD', balanceMinor: 5 },
        { currency: 'BRL', balanceMinor: 7 },
      ]),
    ).toEqual([
      { currency: 'BRL', balanceMinor: 17 },
      { currency: 'USD', balanceMinor: 5 },
    ]);
  });

  it('soma entradas e saídas no intervalo, sem transferências', () => {
    const flows = flowsByCurrency(
      [
        { type: 'INCOME', amountMinor: 10, currency: 'BRL', occurredOn: '2026-06-01' },
        { type: 'EXPENSE', amountMinor: 4, currency: 'BRL', occurredOn: '2026-06-30' },
        { type: 'EXPENSE', amountMinor: 99, currency: 'BRL', occurredOn: '2026-07-01' },
        { type: 'TRANSFER', amountMinor: 50, currency: 'BRL', occurredOn: '2026-06-10' },
      ],
      '2026-06-01',
      '2026-06-30',
    );
    expect(flows.get('BRL')).toEqual({ income: 10, expense: 4 });
    expect(flowsByCurrency([], null, null).size).toBe(0);
  });
});

describe('transferências', () => {
  it('bloqueia moedas diferentes', () => {
    expect(() => assertTransferAllowed({ currency: 'USD' }, { currency: 'BRL' })).toThrow(
      TransferCurrencyError,
    );
    expect(() => assertTransferAllowed({ currency: 'BRL' }, { currency: 'BRL' })).not.toThrow();
  });
});

describe('defaultStatusFor', () => {
  it('data futura vira prevista; até hoje, confirmada', () => {
    expect(defaultStatusFor('2026-06-16', TODAY)).toBe('PROJECTED');
    expect(defaultStatusFor(TODAY, TODAY)).toBe('CONFIRMED');
    expect(defaultStatusFor('2026-01-01', TODAY)).toBe('CONFIRMED');
  });
});

it('corretora é conta de investimento', () => {
  expect(isInvestment({ type: 'INVESTMENT' })).toBe(true);
  expect(isInvestment({ type: 'BANK_CHECKING' })).toBe(false);
});
