import { expensesByDay, intensity, monthGrid } from '../calendar';

describe('calendário', () => {
  it('grade do mês começa no domingo e completa a última semana', () => {
    // Junho de 2026 começa numa segunda e tem 30 dias.
    const g = monthGrid('2026-06');
    expect(g).toHaveLength(5);
    expect(g[0]).toEqual([
      null,
      '2026-06-01',
      '2026-06-02',
      '2026-06-03',
      '2026-06-04',
      '2026-06-05',
      '2026-06-06',
    ]);
    expect(g[4]).toEqual(['2026-06-28', '2026-06-29', '2026-06-30', null, null, null, null]);
    // Fevereiro de 2026 começa num domingo: 4 semanas cheias.
    expect(monthGrid('2026-02').flat().filter(Boolean)).toHaveLength(28);
    expect(monthGrid('2026-02')).toHaveLength(4);
  });

  it('soma saídas por dia numa moeda e calcula a intensidade', () => {
    const totals = expensesByDay(
      [
        { occurredOn: '2026-06-01', amountMinor: 100, currency: 'BRL' },
        { occurredOn: '2026-06-01', amountMinor: 50, currency: 'BRL' },
        { occurredOn: '2026-06-01', amountMinor: 999, currency: 'USD' },
      ],
      'BRL',
    );
    expect(totals).toEqual(new Map([['2026-06-01', 150]]));
    expect([0, 1, 30, 50, 100].map((v) => intensity(v, 100))).toEqual([0, 1, 2, 2, 4]);
    expect(intensity(10, 0)).toBe(0);
  });
});
