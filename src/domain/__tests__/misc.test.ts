import { buildBackup, BackupFormatError, parseBackup, transactionsToCsv } from '../backup';
import { isCurrencyCode } from '../currency';
import {
  addDaysISO,
  endOfMonthISO,
  fromISODate,
  isFuture,
  monthKey,
  startOfMonthISO,
  todayISO,
} from '../dates';
import {
  digitsToMinor,
  formatAmount,
  formatMoney,
  formatSigned,
  splitInstallments,
} from '../money';
import {
  groupByDay,
  initialPeriod,
  isInPeriod,
  monthLabel,
  periodRange,
  shiftPeriod,
  togglePeriodMode,
} from '../period';
import { expensesByCategory, monthlyEvolution } from '../reports';
import {
  accountSchema,
  categorySchema,
  firstError,
  recurrenceSchema,
  transactionSchema,
} from '../schemas';
import { md5, nameUUID } from '../uuid-v3';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

describe('uuid v3', () => {
  it('md5 bate com os vetores do RFC 1321', () => {
    expect(hex(md5(new TextEncoder().encode('')))).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(hex(md5(new TextEncoder().encode('abc')))).toBe('900150983cd24fb0d6963f7d28e17f72');
    const long = '1234567890'.repeat(8);
    expect(hex(md5(new TextEncoder().encode(long)))).toBe('57edf4a22be3c955ac49da2e2107b67a');
  });

  it('igual ao UUID.nameUUIDFromBytes do Java', () => {
    // Java: UUID.nameUUIDFromBytes("abc".getBytes(UTF_8)).toString()
    expect(nameUUID('abc')).toBe('90015098-3cd2-3fb0-9696-3f7d28e17f72');
  });
});

describe('money', () => {
  it('formata pelo idioma', () => {
    expect(formatMoney(123456, 'BRL', 'pt-BR').replace(/\s/g, ' ')).toBe('R$ 1.234,56');
    expect(formatMoney(123456, 'USD', 'en')).toBe('$1,234.56');
    expect(formatAmount(123456, 'en')).toBe('1,234.56');
    expect(formatSigned(-500, 'USD', 'en')).toBe('− $5.00');
    expect(formatSigned(500, 'USD', 'en')).toBe('+ $5.00');
  });

  it('dígitos entram pela direita', () => {
    expect(digitsToMinor('1')).toBe(1);
    expect(digitsToMinor('1,23')).toBe(123);
    expect(digitsToMinor('')).toBe(0);
  });

  it('parcelas somam o total', () => {
    expect(splitInstallments(1000, 3)).toEqual([334, 333, 333]);
    expect(splitInstallments(900, 3)).toEqual([300, 300, 300]);
    expect(() => splitInstallments(100, 0)).toThrow();
  });
});

describe('dates e period', () => {
  it('helpers de data', () => {
    expect(addDaysISO('2026-02-28', 1)).toBe('2026-03-01');
    expect(endOfMonthISO('2028-02-10')).toBe('2028-02-29');
    expect(startOfMonthISO('2026-02-10')).toBe('2026-02-01');
    expect(monthKey('2026-02-10')).toBe('2026-02');
    expect(isFuture('2026-02-11', '2026-02-10')).toBe(true);
    expect(todayISO(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(fromISODate('2026-01-05').getDate()).toBe(5);
  });

  it('períodos', () => {
    const p = initialPeriod('2026-01-31');
    expect(periodRange(p)).toEqual({ from: '2026-01-01', to: '2026-01-31' });
    expect(shiftPeriod(p, 1).ref).toBe('2026-02-28');
    expect(isInPeriod('2026-01-15', p)).toBe(true);
    expect(isInPeriod('2026-02-01', p)).toBe(false);
    const all = togglePeriodMode(p);
    expect(periodRange(all)).toEqual({ from: null, to: null });
    expect(isInPeriod('1999-01-01', all)).toBe(true);
    expect(togglePeriodMode(all).mode).toBe('month');
    expect(monthLabel('2026-06-01', 'MMMM yyyy')).toBe('June 2026');
  });

  it('agrupa por dia', () => {
    const groups = groupByDay([
      { occurredOn: '2026-01-02', id: 1 },
      { occurredOn: '2026-01-02', id: 2 },
      { occurredOn: '2026-01-01', id: 3 },
    ]);
    expect(groups.map((g) => [g.date, g.rows.length])).toEqual([
      ['2026-01-02', 2],
      ['2026-01-01', 1],
    ]);
  });
});

describe('reports', () => {
  const rows = [
    {
      type: 'EXPENSE' as const,
      amountMinor: 300,
      currency: 'BRL',
      occurredOn: '2026-06-01',
      categoryId: 'food',
    },
    {
      type: 'EXPENSE' as const,
      amountMinor: 100,
      currency: 'BRL',
      occurredOn: '2026-06-02',
      categoryId: null,
    },
    {
      type: 'EXPENSE' as const,
      amountMinor: 100,
      currency: 'USD',
      occurredOn: '2026-06-02',
      categoryId: 'food',
    },
    {
      type: 'INCOME' as const,
      amountMinor: 1000,
      currency: 'BRL',
      occurredOn: '2026-05-02',
      categoryId: null,
    },
    {
      type: 'TRANSFER' as const,
      amountMinor: 7,
      currency: 'BRL',
      occurredOn: '2026-05-02',
      categoryId: null,
    },
  ];

  it('gastos por categoria', () => {
    expect(expensesByCategory(rows, '2026-06', 'BRL')).toEqual([
      { categoryId: 'food', totalMinor: 300, share: 0.75 },
      { categoryId: null, totalMinor: 100, share: 0.25 },
    ]);
    expect(expensesByCategory(rows, '2025-01', 'BRL')).toEqual([]);
  });

  it('evolução mensal', () => {
    expect(monthlyEvolution(rows, '2026-06-10', 2, 'BRL')).toEqual([
      { month: '2026-05', income: 1000, expense: 0 },
      { month: '2026-06', income: 0, expense: 400 },
    ]);
  });
});

describe('schemas', () => {
  const tx = {
    type: 'EXPENSE',
    accountId: 'a',
    amountMinor: 100,
    currency: 'BRL',
    occurredOn: '2026-01-01',
    status: 'CONFIRMED',
  };

  it('valida lançamento', () => {
    expect(firstError(transactionSchema.safeParse(tx))).toBeNull();
    expect(firstError(transactionSchema.safeParse({ ...tx, amountMinor: 0 }))).toBe(
      'amount_required',
    );
    expect(firstError(transactionSchema.safeParse({ ...tx, type: 'TRANSFER' }))).toBe(
      'destination_required',
    );
    expect(
      firstError(transactionSchema.safeParse({ ...tx, type: 'TRANSFER', transferAccountId: 'a' })),
    ).toBe('same_account');
  });

  it('valida conta, categoria e recorrência', () => {
    expect(
      firstError(
        accountSchema.safeParse({
          name: ' ',
          type: 'WALLET',
          currency: 'BRL',
          openingBalanceMinor: 0,
        }),
      ),
    ).toBe('name_required');
    expect(firstError(categorySchema.safeParse({ name: 'X', kind: 'INCOME' }))).toBeNull();
    const rec = {
      type: 'EXPENSE',
      accountId: 'a',
      amountMinor: 1,
      currency: 'BRL',
      frequency: 'MONTHLY',
      intervalCount: 1,
      startDate: '2026-02-01',
    };
    expect(firstError(recurrenceSchema.safeParse(rec))).toBeNull();
    expect(firstError(recurrenceSchema.safeParse({ ...rec, endDate: '2026-01-01' }))).toBe(
      'end_before_start',
    );
    expect(firstError(recurrenceSchema.safeParse({ ...rec, count: 0 }))).toBe('count_invalid');
  });

  it('isCurrencyCode', () => {
    expect(isCurrencyCode('EUR')).toBe(true);
    expect(isCurrencyCode('JPY')).toBe(false);
  });
});

describe('backup', () => {
  const data = { accounts: [], categories: [], recurrenceRules: [], transactions: [] };

  it('ida e volta', () => {
    const b = buildBackup(data, new Date('2026-01-01T00:00:00Z'));
    expect(parseBackup(JSON.stringify(b))).toEqual(b);
  });

  it('rejeita arquivo inválido', () => {
    expect(() => parseBackup('nope')).toThrow(BackupFormatError);
    expect(() => parseBackup('{"format":"x"}')).toThrow(BackupFormatError);
  });

  it('gera CSV com aspas quando precisa', () => {
    const csv = transactionsToCsv(
      [
        {
          occurredOn: '2026-01-01',
          type: 'EXPENSE',
          status: 'CONFIRMED',
          amountMinor: 1234,
          currency: 'BRL',
          account: 'Carteira',
          destination: null,
          category: 'Comida, bebida',
          description: 'Diz "oi"',
        },
      ],
      ['date', 'type', 'status', 'amount', 'currency', 'account', 'to', 'category', 'description'],
    );
    expect(csv).toBe(
      'date,type,status,amount,currency,account,to,category,description\n' +
        '2026-01-01,EXPENSE,CONFIRMED,12.34,BRL,Carteira,,"Comida, bebida","Diz ""oi"""\n',
    );
  });
});
