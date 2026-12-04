import type { LedgerRow } from '../balance';
import {
  dailyProjection,
  firstNegative,
  monthlyProjection,
  type ProjectionInput,
  type ProjectionRule,
  projectedBalances,
  sumByCurrency,
  virtualOccurrences,
} from '../projection';
import { occurrenceId, occurrenceKey } from '../recurrence';

const TODAY = '2026-06-15';
const rule = (r: Partial<ProjectionRule> = {}): ProjectionRule => ({
  id: 'r1',
  accountId: 'a',
  categoryId: null,
  type: 'EXPENSE',
  amountMinor: 100,
  currency: 'BRL',
  description: 'Aluguel',
  frequency: 'MONTHLY',
  intervalCount: 1,
  startDate: '2026-01-20',
  ...r,
});
const tx = (r: Partial<LedgerRow>): LedgerRow => ({
  accountId: 'a',
  transferAccountId: null,
  type: 'EXPENSE',
  status: 'CONFIRMED',
  amountMinor: 0,
  occurredOn: TODAY,
  ...r,
});

const input = (over: Partial<ProjectionInput> = {}): ProjectionInput => ({
  accounts: [{ id: 'a', currency: 'BRL', openingBalanceMinor: 1000 }],
  ledger: [],
  rules: [],
  existingOccurrenceKeys: new Set(),
  today: TODAY,
  ...over,
});

describe('virtualOccurrences', () => {
  it('pula ocorrências já gravadas', () => {
    const existing = new Set([occurrenceKey('r1', '2026-06-20')]);
    const out = virtualOccurrences([rule()], '2026-06-16', '2026-08-31', existing);
    expect(out.map((o) => o.occurredOn)).toEqual(['2026-07-20', '2026-08-20']);
    expect(out[0].id).toBe(occurrenceId('r1', '2026-07-20'));
  });

  it('começa depois do que a regra já resolveu', () => {
    const out = virtualOccurrences(
      [rule({ handledThrough: '2026-07-19', count: 12 })],
      '2026-06-16',
      '2026-07-31',
      new Set(),
    );
    expect(out.map((o) => [o.occurredOn, o.label])).toEqual([['2026-07-20', '7/12']]);
  });

  it('janela vazia não gera nada', () => {
    expect(virtualOccurrences([rule()], '2026-07-01', '2026-06-01', new Set())).toEqual([]);
  });

  it('marca n/N com contagem', () => {
    const out = virtualOccurrences([rule({ count: 12 })], '2026-06-16', '2026-06-30', new Set());
    expect(out[0].label).toBe('6/12');
  });
});

describe('projectedBalances', () => {
  it('saldo atual + previstos até a data + ocorrências a partir de amanhã', () => {
    const bal = projectedBalances(
      input({
        ledger: [
          tx({ type: 'INCOME', amountMinor: 500 }),
          tx({ status: 'PROJECTED', amountMinor: 50, occurredOn: '2026-06-10' }),
          tx({ status: 'PROJECTED', amountMinor: 70, occurredOn: '2026-06-25' }),
          tx({ status: 'PROJECTED', amountMinor: 999, occurredOn: '2026-07-01' }),
          tx({ status: 'CONFIRMED', amountMinor: 30, occurredOn: '2026-06-28' }),
        ],
        rules: [rule()],
      }),
      '2026-06-30',
    );
    // 1000 + 500 − 50 (vencido) − 70 − 30 (confirmado futuro) − 100 (aluguel em 20/06)
    expect(bal.get('a')).toBe(1250);
  });

  it('não conta ocorrência de hoje nem de antes (já gravadas ao abrir o app)', () => {
    const bal = projectedBalances(input({ rules: [rule({ startDate: TODAY })] }), '2026-06-30');
    expect(bal.get('a')).toBe(1000);
  });

  it('soma por moeda e projeta 12 meses', () => {
    const inp = input({
      accounts: [
        { id: 'a', currency: 'BRL', openingBalanceMinor: 1000 },
        { id: 'b', currency: 'USD', openingBalanceMinor: 10 },
      ],
      rules: [rule()],
    });
    expect(sumByCurrency(projectedBalances(inp, TODAY), inp.accounts)).toEqual(
      new Map([
        ['BRL', 1000],
        ['USD', 10],
      ]),
    );
    const months = monthlyProjection(inp, 12);
    expect(months).toHaveLength(12);
    expect(months[0]).toMatchObject({ month: '2026-06', endDate: '2026-06-30' });
    expect(months[0].totals.get('BRL')).toBe(900);
    expect(months[11]).toMatchObject({ month: '2027-05', endDate: '2027-05-31' });
    expect(months[11].totals.get('BRL')).toBe(1000 - 100 * 12);
  });
});

describe('volume', () => {
  it('5.000 lançamentos e 20 regras: projeção de 12 meses rápida', () => {
    const ledger: LedgerRow[] = Array.from({ length: 5000 }, (_, i) => ({
      accountId: i % 3 === 0 ? 'b' : 'a',
      transferAccountId: null,
      type: i % 4 === 0 ? 'INCOME' : 'EXPENSE',
      status: i % 10 === 0 ? 'PROJECTED' : 'CONFIRMED',
      amountMinor: 100 + (i % 50),
      occurredOn: `20${20 + (i % 7)}-${String((i % 12) + 1).padStart(2, '0')}-10`,
    }));
    const input: ProjectionInput = {
      accounts: [
        { id: 'a', currency: 'BRL', openingBalanceMinor: 0 },
        { id: 'b', currency: 'BRL', openingBalanceMinor: 0 },
      ],
      ledger,
      rules: Array.from({ length: 20 }, (_, i) =>
        rule({ id: `r${i}`, frequency: i % 2 ? 'WEEKLY' : 'MONTHLY' }),
      ),
      existingOccurrenceKeys: new Set(),
      today: TODAY,
    };
    const start = performance.now();
    const months = monthlyProjection(input, 12);
    expect(months).toHaveLength(12);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe('fatura do cartão na projeção', () => {
  const card = {
    id: 'card',
    currency: 'BRL',
    openingBalanceMinor: 0,
    type: 'BANK_CREDIT',
    closingDay: 5,
    dueDay: 12,
    invoicesSince: '2026-06',
  };
  const checking = { id: 'a', currency: 'BRL', openingBalanceMinor: 1000, type: 'BANK_CHECKING' };

  it('compra no cartão sai da conta só no vencimento da fatura', () => {
    const base = input({
      accounts: [checking, card],
      ledger: [tx({ accountId: 'card', amountMinor: 300, occurredOn: '2026-06-10' })],
    });
    expect(projectedBalances(base, '2026-07-11').get('a')).toBe(1000);
    expect(projectedBalances(base, '2026-07-12').get('a')).toBe(700);
    expect(projectedBalances(base, '2026-07-12').get('card')).toBe(0);
  });

  it('assinatura recorrente no cartão entra na fatura do mês dela', () => {
    const base = input({
      accounts: [checking, card],
      rules: [rule({ accountId: 'card', startDate: '2026-06-20', amountMinor: 50 })],
    });
    expect(projectedBalances(base, '2026-07-12').get('a')).toBe(950);
    expect(projectedBalances(base, '2026-08-12').get('a')).toBe(900);
  });

  it('pagamento agendado não é descontado duas vezes', () => {
    const base = input({
      accounts: [checking, card],
      ledger: [
        tx({ accountId: 'card', amountMinor: 300, occurredOn: '2026-06-10' }),
        tx({
          accountId: 'a',
          transferAccountId: 'card',
          type: 'TRANSFER',
          status: 'PROJECTED',
          amountMinor: 300,
          occurredOn: '2026-07-10',
          invoiceMonth: '2026-07',
        }),
      ],
    });
    expect(projectedBalances(base, '2026-07-31').get('a')).toBe(700);
  });

  it('sem conta para pagar, a fatura não sai de lugar nenhum', () => {
    const base = input({
      accounts: [{ ...card }],
      ledger: [tx({ accountId: 'card', amountMinor: 300, occurredOn: '2026-06-10' })],
    });
    expect(projectedBalances(base, '2026-07-31').get('card')).toBe(-300);
  });

  it('a projeção mensal soma só as contas escolhidas', () => {
    const base = input({
      accounts: [checking, card],
      ledger: [tx({ accountId: 'card', amountMinor: 300, occurredOn: '2026-06-10' })],
    });
    const [jun, jul] = monthlyProjection(base, 2, (a) => a.type !== 'BANK_CREDIT');
    expect(jun.totals.get('BRL')).toBe(1000);
    expect(jul.totals.get('BRL')).toBe(700);
  });
});

describe('dailyProjection', () => {
  const card = {
    id: 'card',
    currency: 'BRL',
    openingBalanceMinor: 0,
    type: 'BANK_CREDIT',
    closingDay: 5,
    dueDay: 12,
    invoicesSince: '2026-06',
  };
  const base = input({
    accounts: [
      { id: 'a', currency: 'BRL', openingBalanceMinor: 1000, type: 'BANK_CHECKING' },
      card,
    ],
    ledger: [
      tx({ amountMinor: 100, status: 'PROJECTED', occurredOn: '2026-06-10' }),
      tx({ amountMinor: 200, status: 'PROJECTED', occurredOn: '2026-06-20' }),
      tx({ accountId: 'card', amountMinor: 900, occurredOn: '2026-06-10' }),
    ],
    rules: [rule({ startDate: '2026-06-25', amountMinor: 50 })],
  });

  it('cada dia bate com projectedBalances', () => {
    const daily = dailyProjection(base, '2026-07-31');
    expect(daily[0].date).toBe(TODAY);
    for (const day of daily) {
      expect(day.balances).toEqual(projectedBalances(base, day.date));
    }
  });

  it('acha o primeiro dia negativo', () => {
    const daily = dailyProjection(base, '2026-07-31');
    expect(firstNegative(daily, ['a'])).toEqual({
      accountId: 'a',
      date: '2026-07-12',
      balanceMinor: 1000 - 100 - 200 - 50 - 900,
    });
    expect(firstNegative(daily, [])).toBeNull();
  });

  it('sem dias à frente, só hoje', () => {
    expect(dailyProjection(base, TODAY)).toHaveLength(1);
  });
});
