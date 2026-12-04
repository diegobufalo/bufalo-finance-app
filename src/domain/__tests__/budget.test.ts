import {
  budgetLevel,
  type BudgetRow,
  budgetTotals,
  limitFor,
  monthBudgets,
  pendingBudgetAlerts,
  type SpendRow,
  spendingByMonth,
} from '../budget';

const row = (r: Partial<BudgetRow>): BudgetRow => ({
  id: 'b1',
  categoryId: 'food',
  currency: 'BRL',
  amountMinor: 1000,
  month: null,
  startMonth: '2026-01',
  rollover: false,
  ...r,
});

const spend = (r: Partial<SpendRow>): SpendRow => ({
  type: 'EXPENSE',
  status: 'CONFIRMED',
  amountMinor: 100,
  currency: 'BRL',
  occurredOn: '2026-03-10',
  categoryId: 'food',
  ...r,
});

describe('orçamento', () => {
  it('linha do mês troca a de todo mês; antes do início não vale', () => {
    const rows = [row({}), row({ id: 'dec', month: '2026-12', amountMinor: 3000 })];
    expect(limitFor(rows, 'food', 'BRL', '2026-03')?.amountMinor).toBe(1000);
    expect(limitFor(rows, 'food', 'BRL', '2026-12')?.amountMinor).toBe(3000);
    expect(limitFor(rows, 'food', 'BRL', '2025-12')).toBeUndefined();
    expect(limitFor(rows, 'food', 'USD', '2026-03')).toBeUndefined();
  });

  it('gasto por mês usa as partes da divisão e ignora entradas e transferências', () => {
    const map = spendingByMonth(
      [
        spend({}),
        spend({ status: 'PROJECTED', amountMinor: 50 }),
        spend({ type: 'INCOME', amountMinor: 999 }),
        spend({ type: 'TRANSFER', amountMinor: 999 }),
        spend({ currency: 'USD', amountMinor: 999 }),
        spend({
          categoryId: null,
          amountMinor: 300,
          splits: [
            { categoryId: 'food', amountMinor: 200 },
            { categoryId: 'home', amountMinor: 100 },
          ],
        }),
      ],
      'BRL',
      false,
    );
    expect(map.get('2026-03')?.get('food')).toBe(300);
    expect(map.get('2026-03')?.get('home')).toBe(100);
    expect(
      spendingByMonth([spend({ status: 'PROJECTED' })], 'BRL', true)
        .get('2026-03')
        ?.get('food'),
    ).toBe(100);
  });

  it('níveis: até 80% ok, até 100% atenção, acima estourado', () => {
    expect(budgetLevel(799, 1000)).toBe('ok');
    expect(budgetLevel(800, 1000)).toBe('warn');
    expect(budgetLevel(1000, 1000)).toBe('warn');
    expect(budgetLevel(1001, 1000)).toBe('over');
    expect(budgetLevel(0, 0)).toBe('ok');
  });

  it('sobra acumulada soma a sobra e o estouro dos meses anteriores', () => {
    const rows = [row({ rollover: true, startMonth: '2026-01' })];
    const spending = spendingByMonth(
      [
        spend({ occurredOn: '2026-01-10', amountMinor: 600 }),
        spend({ occurredOn: '2026-02-10', amountMinor: 1200 }),
        spend({ occurredOn: '2026-03-10', amountMinor: 500 }),
      ],
      'BRL',
      false,
    );
    const [mar] = monthBudgets(rows, spending, '2026-03', 'BRL');
    expect(mar).toMatchObject({
      carryMinor: 200,
      availableMinor: 1200,
      spentMinor: 500,
      level: 'ok',
      rollover: true,
    });
    const [noRoll] = monthBudgets([row({})], spending, '2026-03', 'BRL');
    expect(noRoll.carryMinor).toBe(0);
  });

  it('ordena pelo mais comprometido e soma os totais', () => {
    const rows = [row({}), row({ id: 'b2', categoryId: 'home', amountMinor: 500 })];
    const spending = spendingByMonth(
      [spend({ amountMinor: 200 }), spend({ categoryId: 'home', amountMinor: 600 })],
      'BRL',
      false,
    );
    const list = monthBudgets(rows, spending, '2026-03', 'BRL');
    expect(list.map((b) => [b.categoryId, b.level])).toEqual([
      ['home', 'over'],
      ['food', 'ok'],
    ]);
    expect(budgetTotals(list)).toEqual({ availableMinor: 1500, spentMinor: 800, level: 'ok' });
  });

  it('alerta uma vez por categoria e nível no mês', () => {
    const rows = [row({})];
    const spending = spendingByMonth([spend({ amountMinor: 900 })], 'BRL', false);
    const list = monthBudgets(rows, spending, '2026-03', 'BRL');
    expect(pendingBudgetAlerts(list, '2026-03', new Set())).toEqual([
      { key: '2026-03:food:warn', categoryId: 'food', level: 'warn' },
    ]);
    expect(pendingBudgetAlerts(list, '2026-03', new Set(['2026-03:food:warn']))).toEqual([]);
  });
});
