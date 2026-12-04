import {
  breakdown,
  emptyFilter,
  type Entry,
  entryState,
  focusCategory,
  matchesFilter,
  NO_CATEGORY,
  normalizeSearch,
  sortEntries,
} from '../entries';

const TODAY = '2026-06-15';

const entry = (e: Partial<Entry>): Entry => ({
  id: 'x',
  stored: true,
  ruleId: null,
  occurrenceDate: null,
  accountId: 'a',
  categoryId: 'food',
  type: 'EXPENSE',
  status: 'CONFIRMED',
  amountMinor: 100,
  currency: 'BRL',
  description: null,
  occurredOn: '2026-06-10',
  label: null,
  ...e,
});

describe('entryState', () => {
  it('realizado, previsto e atrasado', () => {
    expect(entryState(entry({}), TODAY)).toBe('done');
    expect(entryState(entry({ status: 'PROJECTED', occurredOn: TODAY }), TODAY)).toBe('planned');
    expect(entryState(entry({ status: 'PROJECTED', occurredOn: '2026-06-14' }), TODAY)).toBe(
      'overdue',
    );
  });
});

describe('matchesFilter', () => {
  const done = entry({ id: 'd' });
  const late = entry({ id: 'l', status: 'PROJECTED', occurredOn: '2026-06-01', categoryId: null });
  const next = entry({ id: 'n', status: 'PROJECTED', occurredOn: '2026-06-20', accountId: 'b' });
  const all = [done, late, next];
  const ids = (f: Partial<typeof emptyFilter>) =>
    all.filter((e) => matchesFilter(e, { ...emptyFilter, ...f }, TODAY)).map((e) => e.id);

  it('status', () => {
    expect(ids({})).toEqual(['d', 'l', 'n']);
    expect(ids({ status: 'done' })).toEqual(['d']);
    expect(ids({ status: 'planned' })).toEqual(['l', 'n']);
  });

  it('categoria, sem categoria e conta', () => {
    expect(ids({ categoryId: 'food' })).toEqual(['d', 'n']);
    expect(ids({ categoryId: NO_CATEGORY })).toEqual(['l']);
    expect(ids({ accountId: 'b' })).toEqual(['n']);
  });
});

describe('lançamento dividido', () => {
  const split = entry({
    id: 's',
    categoryId: null,
    amountMinor: 1000,
    splits: [
      { categoryId: 'food', amountMinor: 700 },
      { categoryId: 'home', amountMinor: 300 },
    ],
  });

  it('aparece no filtro de cada categoria da divisão', () => {
    expect(matchesFilter(split, { ...emptyFilter, categoryId: 'home' }, TODAY)).toBe(true);
    expect(matchesFilter(split, { ...emptyFilter, categoryId: 'food' }, TODAY)).toBe(true);
    expect(matchesFilter(split, { ...emptyFilter, categoryId: NO_CATEGORY }, TODAY)).toBe(false);
  });

  it('divide o valor entre as categorias no detalhamento', () => {
    const [b] = breakdown([split, entry({ id: 'f', amountMinor: 100 })], TODAY);
    expect(b.totalMinor).toBe(1100);
    expect(b.count).toBe(2);
    expect(b.byCategory).toEqual([
      { key: 'food', totalMinor: 800, count: 2, share: 800 / 1100 },
      { key: 'home', totalMinor: 300, count: 1, share: 300 / 1100 },
    ]);
  });

  it('com filtro de categoria, vale só a parte dela', () => {
    expect(focusCategory(split, 'home').amountMinor).toBe(300);
    expect(focusCategory(split, null).amountMinor).toBe(1000);
    expect(focusCategory(entry({ amountMinor: 50 }), 'food').amountMinor).toBe(50);
  });
});

describe('breakdown', () => {
  it('separa realizado, previsto e atrasado e divide por categoria e conta', () => {
    const [b] = breakdown(
      [
        entry({ amountMinor: 300 }),
        entry({ amountMinor: 100, categoryId: null, accountId: 'b' }),
        entry({ amountMinor: 50, status: 'PROJECTED', occurredOn: '2026-06-01' }),
        entry({ amountMinor: 50, status: 'PROJECTED', occurredOn: '2026-06-30' }),
      ],
      TODAY,
    );
    expect(b).toMatchObject({
      currency: 'BRL',
      totalMinor: 500,
      doneMinor: 400,
      plannedMinor: 50,
      overdueMinor: 50,
      overdueCount: 1,
      count: 4,
    });
    expect(b.byCategory).toEqual([
      { key: 'food', totalMinor: 400, count: 3, share: 0.8 },
      { key: NO_CATEGORY, totalMinor: 100, count: 1, share: 0.2 },
    ]);
    expect(b.byAccount.map((a) => [a.key, a.totalMinor])).toEqual([
      ['a', 400],
      ['b', 100],
    ]);
    expect(b.doneMinor + b.plannedMinor + b.overdueMinor).toBe(b.totalMinor);
  });

  it('não soma moedas diferentes', () => {
    const out = breakdown(
      [entry({ currency: 'USD' }), entry({ currency: 'BRL' }), entry({ currency: 'BRL' })],
      TODAY,
    );
    expect(out.map((b) => [b.currency, b.totalMinor])).toEqual([
      ['BRL', 200],
      ['USD', 100],
    ]);
    expect(breakdown([], TODAY)).toEqual([]);
  });
});

describe('sortEntries', () => {
  const a = entry({ id: 'a', occurredOn: '2026-06-01' });
  const b = entry({ id: 'b', occurredOn: '2026-06-02' });
  const p = entry({ id: 'p', occurredOn: '2026-06-02', status: 'PROJECTED' });

  it('recentes primeiro, previstos antes no mesmo dia', () => {
    expect(sortEntries([a, b, p], 'all').map((e) => e.id)).toEqual(['p', 'b', 'a']);
  });

  it('em previstos, a próxima data primeiro', () => {
    expect(sortEntries([b, a], 'planned').map((e) => e.id)).toEqual(['a', 'b']);
  });
});

it('normalizeSearch ignora acentos e caixa', () => {
  expect(normalizeSearch('  Pão de Açúcar ')).toBe('pao de acucar');
});
