import { assetCosts, sortValuations, suggestAsset, valueOn } from '../assets';

describe('patrimônios', () => {
  const vals = [
    { valueMinor: 100, valuedOn: '2026-01-10', createdAt: 1 },
    { valueMinor: 300, valuedOn: '2026-03-01', createdAt: 2 },
    { valueMinor: 200, valuedOn: '2026-03-01', createdAt: 3 },
  ];

  it('valor atual é a avaliação mais recente', () => {
    expect(sortValuations(vals).map((v) => v.valueMinor)).toEqual([200, 300, 100]);
    expect(valueOn(vals, '2026-12-31')?.valueMinor).toBe(200);
    expect(valueOn(vals, '2026-02-01')?.valueMinor).toBe(100);
    expect(valueOn(vals, '2025-12-31')).toBeUndefined();
  });

  it('custo no mês, no ano e por categoria', () => {
    const rows = [
      { categoryId: 'ins', type: 'EXPENSE' as const, amountMinor: 1200, occurredOn: '2026-02-10' },
      { categoryId: 'fix', type: 'EXPENSE' as const, amountMinor: 300, occurredOn: '2026-06-05' },
      { categoryId: 'fix', type: 'INCOME' as const, amountMinor: 100, occurredOn: '2026-06-20' },
      { categoryId: 'fix', type: 'EXPENSE' as const, amountMinor: 999, occurredOn: '2025-06-05' },
      { categoryId: null, type: 'TRANSFER' as const, amountMinor: 5, occurredOn: '2026-06-05' },
    ];
    expect(assetCosts(rows, '2026-06-30')).toEqual({
      monthMinor: 200,
      yearMinor: 1400,
      byCategory: [
        { categoryId: 'ins', totalMinor: 1200 },
        { categoryId: 'fix', totalMinor: 200 },
      ],
    });
  });

  it('sugere o patrimônio do último lançamento com a mesma descrição', () => {
    const history = [
      { description: 'Revisão', assetId: 'car', occurredOn: '2026-01-01' },
      { description: 'revisão ', assetId: 'moto', occurredOn: '2026-05-01' },
      { description: 'Revisão', assetId: null, occurredOn: '2026-06-01' },
    ];
    expect(suggestAsset(history, 'REVISÃO')).toBe('moto');
    expect(suggestAsset(history, 'Seguro')).toBeNull();
    expect(suggestAsset(history, '  ')).toBeNull();
  });
});
