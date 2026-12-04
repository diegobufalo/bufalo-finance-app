import { detectSubscriptions, normalizeDescription, yearlyCost } from '../subscriptions';

const row = (occurredOn: string, description: string, amountMinor = 3990, extra = {}) => ({
  accountId: 'card',
  categoryId: 'fun',
  amountMinor,
  currency: 'BRL',
  description,
  occurredOn,
  ...extra,
});

describe('assinaturas', () => {
  it('normaliza a descrição', () => {
    expect(normalizeDescription('NETFLIX.COM  *123 São Paulo')).toBe('netflix com sao paulo');
  });

  it('acha cobrança mensal e anual e ignora o resto', () => {
    const rows = [
      row('2026-03-05', 'Netflix *1'),
      row('2026-04-05', 'NETFLIX *2', 4000),
      row('2026-05-06', 'netflix'),
      row('2026-05-20', 'Netflix', 9999), // valor fora dos 5%
      row('2024-01-10', 'Domínio', 5000),
      row('2025-01-12', 'Dominio', 5000),
      row('2026-01-11', 'dominio', 5100),
      row('2026-03-01', 'Mercado', 100),
      row('2026-03-02', 'Mercado', 100),
      row('2026-03-09', 'Mercado', 100),
      row('2026-01-01', 'Spotify'),
      row('2026-02-01', 'Spotify'),
      row('2026-03-01', 'Spotify', 3990, { recurrenceId: 'r' }),
      row('2025-01-01', 'Antiga'),
      row('2025-02-01', 'Antiga'),
      row('2025-03-01', 'Antiga'),
      row('2026-01-01', 'Academia'),
      row('2026-02-01', 'Academia'),
      row('2026-03-01', 'Academia'),
    ];
    const found = detectSubscriptions(rows, ['ACADEMIA'], '2026-06-01');
    expect(found.map((s) => [s.description, s.frequency, s.count, s.nextOn])).toEqual([
      ['netflix', 'MONTHLY', 3, '2026-06-06'],
      ['dominio', 'YEARLY', 3, '2027-01-11'],
    ]);
  });

  it('custo anual', () => {
    expect(yearlyCost({ amountMinor: 1000, frequency: 'MONTHLY' })).toBe(12000);
    expect(yearlyCost({ amountMinor: 1000, frequency: 'WEEKLY', intervalCount: 2 })).toBe(26000);
    expect(yearlyCost({ amountMinor: 1000, frequency: 'YEARLY' })).toBe(1000);
  });
});
