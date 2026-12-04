import type { LedgerRow } from '../balance';
import {
  averageMonthlyExpenses,
  contributedInMonth,
  contributionLeft,
  type GoalLike,
  monthsCovered,
  movementsBalance,
  reachMonth,
  reservedByAccount,
  suggestedMonthly,
  usesMovements,
} from '../goals';

const goal = (g: Partial<GoalLike>): GoalLike => ({
  id: 'g',
  kind: 'INVESTMENT',
  accountId: 'broker',
  monthlyContributionMinor: 1000,
  targetMinor: null,
  ...g,
});

const tx = (r: Partial<LedgerRow & { currency: string }>) => ({
  accountId: 'a',
  transferAccountId: null,
  type: 'EXPENSE' as const,
  status: 'CONFIRMED' as const,
  amountMinor: 100,
  occurredOn: '2026-06-10',
  currency: 'BRL',
  ...r,
});

describe('metas', () => {
  it('corretora guarda no saldo; caixinha, em movimentações', () => {
    expect(usesMovements(goal({}), 'INVESTMENT')).toBe(false);
    expect(usesMovements(goal({ kind: 'SAVING' }), 'BANK_CHECKING')).toBe(true);
    expect(usesMovements(goal({ kind: 'EMERGENCY' }), 'INVESTMENT')).toBe(false);
    expect(usesMovements(goal({ kind: 'EMERGENCY' }), 'BANK_CHECKING')).toBe(true);
  });

  it('aporte do mês são as transferências confirmadas para a conta', () => {
    const ledger = [
      tx({ type: 'TRANSFER', transferAccountId: 'broker', amountMinor: 600 }),
      tx({ type: 'TRANSFER', transferAccountId: 'broker', amountMinor: 50, status: 'PROJECTED' }),
      tx({
        type: 'TRANSFER',
        transferAccountId: 'broker',
        amountMinor: 70,
        occurredOn: '2026-05-01',
      }),
      tx({ type: 'TRANSFER', transferAccountId: 'other', amountMinor: 80 }),
    ];
    const done = contributedInMonth('broker', ledger, '2026-06');
    expect(done).toBe(600);
    expect(contributionLeft(goal({}), done)).toBe(400);
    expect(contributionLeft(goal({}), 1500)).toBe(0);
    expect(contributionLeft(goal({ monthlyContributionMinor: null }), 0)).toBe(0);
  });

  it('caixinhas separam parte do saldo da conta', () => {
    const goals = [
      goal({ id: 's1', kind: 'SAVING', accountId: 'chk' }),
      goal({ id: 's2', kind: 'SAVING', accountId: 'chk' }),
      goal({ id: 'inv', kind: 'INVESTMENT', accountId: 'broker' }),
      { ...goal({ id: 'old', kind: 'SAVING', accountId: 'chk' }), archived: true },
    ];
    const moves = [
      { goalId: 's1', amountMinor: 1000 },
      { goalId: 's1', amountMinor: -200 },
      { goalId: 's2', amountMinor: 400 },
      { goalId: 'old', amountMinor: 999 },
    ];
    expect(movementsBalance(moves.filter((m) => m.goalId === 's1'))).toBe(800);
    const types = new Map([
      ['chk', 'BANK_CHECKING'],
      ['broker', 'INVESTMENT'],
    ]);
    expect(reservedByAccount(goals, moves, types)).toEqual(new Map([['chk', 1200]]));
  });

  it('sugere o aporte para chegar ao alvo no prazo', () => {
    expect(suggestedMonthly(12000, 0, '2026-01-15', '2027-01-15')).toBe(1000);
    expect(suggestedMonthly(1000, 1500, '2026-01-15', '2027-01-15')).toBe(0);
    expect(suggestedMonthly(1000, 0, '2026-01-15', '2026-01-20')).toBe(1000);
  });

  it('mês em que alcança o alvo', () => {
    expect(reachMonth(10000, 4000, 1000, '2026-01-15')).toBe('2026-07');
    expect(reachMonth(10000, 10000, 0, '2026-01-15')).toBe('2026-01');
    expect(reachMonth(10000, 0, 0, '2026-01-15')).toBeNull();
  });

  it('reserva de emergência: média dos 6 meses fechados e meses cobertos', () => {
    const ledger = [
      tx({ occurredOn: '2026-01-10', amountMinor: 600 }),
      tx({ occurredOn: '2026-06-10', amountMinor: 1200 }),
      tx({ occurredOn: '2026-07-01', amountMinor: 9999 }),
      tx({ occurredOn: '2025-12-31', amountMinor: 9999 }),
      tx({ occurredOn: '2026-03-10', amountMinor: 9999, status: 'PROJECTED' }),
      tx({ occurredOn: '2026-03-10', amountMinor: 9999, currency: 'USD' }),
    ];
    expect(averageMonthlyExpenses(ledger, '2026-07-15', 'BRL')).toBe(300);
    expect(monthsCovered(1000, 300)).toBe(3.3);
    expect(monthsCovered(1000, 0)).toBe(0);
  });
});
