import {
  amountForCategory,
  categoryAmounts,
  groupSplits,
  splitError,
  splitRemainder,
} from '../splits';

const tx = { categoryId: 'food', amountMinor: 1000 };

describe('splits', () => {
  it('sem divisão, o total é da categoria do lançamento', () => {
    expect(categoryAmounts(tx)).toEqual([{ categoryId: 'food', amountMinor: 1000 }]);
    expect(categoryAmounts(tx, [])).toEqual([{ categoryId: 'food', amountMinor: 1000 }]);
  });

  it('com divisão, devolve as partes', () => {
    const parts = [
      { categoryId: 'food', amountMinor: 700 },
      { categoryId: 'home', amountMinor: 300 },
    ];
    expect(categoryAmounts({ categoryId: null, amountMinor: 1000 }, parts)).toEqual(parts);
    expect(amountForCategory({ categoryId: null, amountMinor: 1000 }, parts, 'home')).toBe(300);
    expect(amountForCategory({ categoryId: null, amountMinor: 1000 }, parts, 'x')).toBe(0);
    expect(amountForCategory(tx, null, 'food')).toBe(1000);
  });

  it('calcula o que falta distribuir', () => {
    expect(splitRemainder(1000, [{ categoryId: 'a', amountMinor: 400 }])).toBe(600);
    expect(splitRemainder(1000, [{ categoryId: 'a', amountMinor: 1200 }])).toBe(-200);
  });

  it('valida a divisão', () => {
    const a = { categoryId: 'a', amountMinor: 600 };
    const b = { categoryId: 'b', amountMinor: 400 };
    expect(splitError(1000, [a, b])).toBeNull();
    expect(splitError(1000, [a])).toBe('split_min_parts');
    expect(splitError(1000, [a, { ...b, categoryId: null }])).toBe('split_category_required');
    expect(splitError(1000, [a, { ...b, amountMinor: 0 }])).toBe('split_amount_required');
    expect(splitError(1100, [a, b])).toBe('split_sum_mismatch');
  });

  it('agrupa por lançamento', () => {
    const map = groupSplits([
      { transactionId: 't1', categoryId: 'a', amountMinor: 1 },
      { transactionId: 't1', categoryId: 'b', amountMinor: 2 },
      { transactionId: 't2', categoryId: 'a', amountMinor: 3 },
    ]);
    expect(map.get('t1')).toHaveLength(2);
    expect(map.get('t2')).toEqual([{ categoryId: 'a', amountMinor: 3 }]);
  });
});
