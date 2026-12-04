import {
  installmentLabel,
  occurrenceDate,
  occurrenceId,
  occurrenceIndex,
  occurrencesBetween,
  splitRule,
  type RuleSchedule,
} from '../recurrence';

const monthly = (startDate: string, extra: Partial<RuleSchedule> = {}): RuleSchedule => ({
  frequency: 'MONTHLY',
  intervalCount: 1,
  startDate,
  ...extra,
});

describe('occurrenceDate', () => {
  it('mantém o dia 31 depois de meses curtos', () => {
    const rule = monthly('2026-01-31');
    const dates = [0, 1, 2, 3, 4].map((n) => occurrenceDate(rule, n));
    expect(dates).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
  });

  it('usa 29/02 em ano bissexto e 28/02 nos outros', () => {
    const rule: RuleSchedule = { frequency: 'YEARLY', intervalCount: 1, startDate: '2024-02-29' };
    expect([0, 1, 4].map((n) => occurrenceDate(rule, n))).toEqual([
      '2024-02-29',
      '2025-02-28',
      '2028-02-29',
    ]);
  });

  it('respeita o intervalo', () => {
    expect(occurrenceDate(monthly('2026-01-15', { intervalCount: 3 }), 2)).toBe('2026-07-15');
    const weekly: RuleSchedule = { frequency: 'WEEKLY', intervalCount: 2, startDate: '2026-01-01' };
    expect(occurrenceDate(weekly, 1)).toBe('2026-01-15');
    const daily: RuleSchedule = { frequency: 'DAILY', intervalCount: 1, startDate: '2026-12-31' };
    expect(occurrenceDate(daily, 1)).toBe('2027-01-01');
  });

  it('trata intervalo inválido como 1', () => {
    expect(occurrenceDate(monthly('2026-01-10', { intervalCount: 0 }), 1)).toBe('2026-02-10');
  });
});

describe('occurrencesBetween', () => {
  it('para na data final', () => {
    const rule = monthly('2026-01-10', { endDate: '2026-03-10' });
    expect(occurrencesBetween(rule, '2026-01-01', '2026-12-31').map((o) => o.date)).toEqual([
      '2026-01-10',
      '2026-02-10',
      '2026-03-10',
    ]);
  });

  it('para no número de vezes', () => {
    const rule = monthly('2026-01-10', { count: 2 });
    expect(occurrencesBetween(rule, '2026-01-01', '2026-12-31')).toEqual([
      { index: 0, date: '2026-01-10' },
      { index: 1, date: '2026-02-10' },
    ]);
  });

  it('começa no meio da regra com o índice certo', () => {
    const rule = monthly('2020-01-31');
    expect(occurrencesBetween(rule, '2026-02-01', '2026-03-31')).toEqual([
      { index: 73, date: '2026-02-28' },
      { index: 74, date: '2026-03-31' },
    ]);
    const daily: RuleSchedule = { frequency: 'DAILY', intervalCount: 1, startDate: '2020-01-01' };
    expect(occurrencesBetween(daily, '2026-01-01', '2026-01-02').map((o) => o.date)).toEqual([
      '2026-01-01',
      '2026-01-02',
    ]);
  });

  it('não devolve nada antes do início', () => {
    expect(occurrencesBetween(monthly('2026-05-01'), '2026-01-01', '2026-04-30')).toEqual([]);
  });
});

describe('occurrenceIndex', () => {
  const rule = monthly('2026-01-31', { count: 3 });
  it('acha o índice de uma data da regra', () => {
    expect(occurrenceIndex(rule, '2026-02-28')).toBe(1);
  });
  it('devolve null para data fora da regra', () => {
    expect(occurrenceIndex(rule, '2026-02-27')).toBeNull();
    expect(occurrenceIndex(rule, '2026-04-30')).toBeNull();
    expect(
      occurrenceIndex(monthly('2026-01-01', { endDate: '2026-01-31' }), '2026-02-01'),
    ).toBeNull();
  });
});

describe('occurrenceId', () => {
  it('é estável e depende da regra e da data', () => {
    const a = occurrenceId('rule-1', '2026-01-31');
    expect(a).toBe(occurrenceId('rule-1', '2026-01-31'));
    expect(a).not.toBe(occurrenceId('rule-1', '2026-02-28'));
    expect(a).not.toBe(occurrenceId('rule-2', '2026-01-31'));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-3[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('splitRule', () => {
  it('encerra a regra na véspera e a nova continua do ponto', () => {
    expect(splitRule(monthly('2026-01-31', { count: 5 }), '2026-02-28')).toEqual({
      endBefore: '2026-02-27',
      handledThrough: '2026-02-27',
    });
  });

  it('mantém o que já foi resolvido depois da data', () => {
    const rule = monthly('2026-01-10', { handledThrough: '2026-04-10' });
    expect(splitRule(rule, '2026-02-10').handledThrough).toBe('2026-04-10');
  });

  it('sem fim da regra atual quando a ocorrência é a primeira', () => {
    expect(splitRule(monthly('2026-01-10'), '2026-01-10').endBefore).toBeNull();
  });
});

describe('installmentLabel', () => {
  it('mostra n/N só quando há contagem', () => {
    expect(installmentLabel(monthly('2026-01-01', { count: 10 }), 0)).toBe('1/10');
    expect(installmentLabel(monthly('2026-01-01'), 0)).toBeNull();
  });
});
