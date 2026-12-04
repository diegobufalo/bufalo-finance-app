import type { BudgetRow } from '../budget';
import { type SimulationInput, simulate, spendablePerDay } from '../simulation';

const TODAY = '2026-06-15';

const budget = (b: Partial<BudgetRow>): BudgetRow => ({
  id: 'b-home',
  categoryId: 'home',
  currency: 'BRL',
  amountMinor: 1000,
  month: null,
  startMonth: '2026-01',
  rollover: false,
  ...b,
});

const input = (over: Partial<SimulationInput> = {}): SimulationInput => ({
  accounts: [
    { id: 'chk', currency: 'BRL', openingBalanceMinor: 10000, type: 'BANK_CHECKING' },
    { id: 'broker', currency: 'BRL', openingBalanceMinor: 0, type: 'INVESTMENT' },
  ],
  ledger: [],
  rules: [],
  existingOccurrenceKeys: new Set(),
  today: TODAY,
  budgets: [],
  goals: [],
  ...over,
});

const rent = {
  id: 'rent',
  accountId: 'chk',
  categoryId: 'home',
  type: 'EXPENSE' as const,
  amountMinor: 800,
  currency: 'BRL',
  description: 'Aluguel',
  frequency: 'MONTHLY' as const,
  intervalCount: 1,
  startDate: '2026-06-20',
};

describe('simulate', () => {
  it('sem metas, é a projeção comum separada em disponível e investido', () => {
    const [jun] = simulate(input(), 1);
    expect(jun.available.get('BRL')).toBe(10000);
    expect(jun.invested.get('BRL')).toBe(0);
  });

  it('recorrência coberta pela meta não conta duas vezes', () => {
    const months = simulate(input({ rules: [rent], budgets: [budget({})] }), 2);
    // Aluguel de 800 + 200 que faltam para a meta de 1.000, por mês.
    expect(months.map((m) => m.available.get('BRL'))).toEqual([9000, 8000]);
  });

  it('o que já se sabe acima da meta conta inteiro', () => {
    const months = simulate(
      input({ rules: [{ ...rent, amountMinor: 1500 }], budgets: [budget({})] }),
      1,
    );
    expect(months[0].available.get('BRL')).toBe(8500);
  });

  it('gasto já feito no mês conta como parte da meta', () => {
    const ledger = [
      {
        id: 't',
        accountId: 'chk',
        transferAccountId: null,
        type: 'EXPENSE' as const,
        status: 'CONFIRMED' as const,
        amountMinor: 600,
        occurredOn: '2026-06-02',
        currency: 'BRL',
        categoryId: 'home',
      },
    ];
    const [jun] = simulate(input({ ledger, budgets: [budget({})] }), 1);
    expect(jun.available.get('BRL')).toBe(10000 - 600 - 400);
  });

  it('aporte planejado sai do disponível e entra no investido, descontando o já feito', () => {
    const ledger = [
      {
        id: 't',
        accountId: 'chk',
        transferAccountId: 'broker',
        type: 'TRANSFER' as const,
        status: 'CONFIRMED' as const,
        amountMinor: 300,
        occurredOn: '2026-06-05',
        currency: 'BRL',
        categoryId: null,
      },
    ];
    const goals = [
      {
        id: 'g',
        accountId: 'broker',
        sourceAccountId: 'chk',
        currency: 'BRL',
        monthlyContributionMinor: 1000,
      },
    ];
    const months = simulate(input({ ledger, goals }), 2);
    expect(months.map((m) => [m.available.get('BRL'), m.invested.get('BRL')])).toEqual([
      [9000, 1000],
      [8000, 2000],
    ]);
  });

  it('valores simulados trocam os das metas sem mexer no resto', () => {
    const goals = [
      {
        id: 'g',
        accountId: 'broker',
        sourceAccountId: 'chk',
        currency: 'BRL',
        monthlyContributionMinor: 1000,
      },
    ];
    const months = simulate(input({ goals, budgets: [budget({})] }), 2, {
      goals: new Map([['g', 2000]]),
      budgets: new Map([['b-home', 500]]),
    });
    expect(months.map((m) => [m.available.get('BRL'), m.invested.get('BRL')])).toEqual([
      [7500, 2000],
      [5000, 4000],
    ]);
  });

  it('meta numa conta que não é corretora não move dinheiro', () => {
    const goals = [
      {
        id: 'g',
        accountId: 'chk',
        sourceAccountId: null,
        currency: 'BRL',
        monthlyContributionMinor: 500,
      },
    ];
    expect(simulate(input({ goals }), 1)[0].available.get('BRL')).toBe(10000);
  });
});

it('quanto dá para gastar por dia até o fim do mês, contando hoje', () => {
  expect(spendablePerDay(16000, 1000, '2026-06-16')).toEqual({
    perDayMinor: 1000,
    days: 15,
    poolMinor: 15000,
  });
  expect(spendablePerDay(500, 1000, '2026-06-30').perDayMinor).toBe(0);
});
