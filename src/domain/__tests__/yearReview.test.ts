import { type ReviewRow, yearReview } from '../yearReview';

let n = 0;
const r = (x: Partial<ReviewRow>): ReviewRow => ({
  id: String(++n),
  accountId: 'chk',
  transferAccountId: null,
  type: 'EXPENSE',
  status: 'CONFIRMED',
  amountMinor: 100,
  currency: 'BRL',
  occurredOn: '2026-03-10',
  categoryId: 'food',
  ...x,
});

it('resume o ano: totais, campeã, maior gasto, mês mais econômico, aportes e patrimônios', () => {
  const rows = [
    r({ amountMinor: 300, occurredOn: '2026-01-05' }),
    r({ amountMinor: 1000, occurredOn: '2026-02-05', categoryId: 'home', assetId: 'car' }),
    r({ amountMinor: 200, occurredOn: '2026-03-05', type: 'INCOME', assetId: 'car' }),
    r({ amountMinor: 50, occurredOn: '2026-03-06' }),
    r({
      amountMinor: 600,
      occurredOn: '2026-12-01',
      categoryId: null,
      splits: [
        { categoryId: 'food', amountMinor: 500 },
        { categoryId: 'fun', amountMinor: 100 },
      ],
    }),
    r({ type: 'INCOME', amountMinor: 5000, occurredOn: '2026-01-01', categoryId: null }),
    r({ type: 'TRANSFER', transferAccountId: 'broker', amountMinor: 700 }),
    r({ type: 'TRANSFER', transferAccountId: 'other', amountMinor: 999 }),
    r({ amountMinor: 9999, status: 'PROJECTED' }),
    r({ amountMinor: 9999, currency: 'USD' }),
    r({ amountMinor: 9999, occurredOn: '2025-12-31' }),
  ];
  const y = yearReview(rows, '2026', 'BRL', new Set(['broker']), '2026-12-15');
  expect(y).toMatchObject({
    incomeMinor: 5200,
    expenseMinor: 1950,
    topCategory: { categoryId: 'home', totalMinor: 1000 },
    cheapestMonth: { month: '2026-03', totalMinor: 50 },
    investedMinor: 700,
    assetCosts: [{ assetId: 'car', totalMinor: 800 }],
  });
  expect(y.biggestExpense?.amountMinor).toBe(1000);
  expect(y.monthly).toHaveLength(12);
  expect(y.monthly[11]).toEqual({ month: '2026-12', expenseMinor: 600 });
});

it('ano sem nada', () => {
  const y = yearReview([], '2026', 'BRL', new Set(), '2026-06-01');
  expect(y).toMatchObject({ topCategory: null, biggestExpense: null, cheapestMonth: null });
});
