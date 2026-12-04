import {
  addMonthKey,
  type CardConfig,
  cardDebt,
  cardInstallmentPlan,
  cardInvoices,
  type CardRow,
  currentInvoice,
  invoiceClosingDate,
  invoiceDueDate,
  invoiceMonthFor,
  pendingInvoicePayments,
  rowInvoiceMonth,
} from '../invoice';

const card: CardConfig = {
  id: 'card',
  closingDay: 5,
  dueDay: 12,
  openingBalanceMinor: 0,
  invoicesSince: '2026-03',
};

const buy = (occurredOn: string, amountMinor: number, extra: Partial<CardRow> = {}): CardRow => ({
  accountId: 'card',
  transferAccountId: null,
  type: 'EXPENSE',
  status: 'CONFIRMED',
  amountMinor,
  occurredOn,
  ...extra,
});

const pay = (occurredOn: string, amountMinor: number, extra: Partial<CardRow> = {}): CardRow => ({
  accountId: 'checking',
  transferAccountId: 'card',
  type: 'TRANSFER',
  status: 'CONFIRMED',
  amountMinor,
  occurredOn,
  ...extra,
});

describe('datas da fatura', () => {
  it('compra antes do fechamento fica no mês; no dia do fechamento vai para o seguinte', () => {
    expect(invoiceMonthFor('2026-03-04', 5)).toBe('2026-03');
    expect(invoiceMonthFor('2026-03-05', 5)).toBe('2026-04');
    expect(invoiceMonthFor('2026-12-20', 5)).toBe('2027-01');
  });

  it('fechamento no dia 31 cai no último dia de mês curto', () => {
    expect(invoiceClosingDate('2026-02', 31)).toBe('2026-02-28');
    expect(invoiceMonthFor('2026-02-27', 31)).toBe('2026-02');
    expect(invoiceMonthFor('2026-02-28', 31)).toBe('2026-03');
  });

  it('vencimento depois do fechamento é no mesmo mês; antes, no seguinte', () => {
    expect(invoiceDueDate('2026-03', 5, 12)).toBe('2026-03-12');
    expect(invoiceDueDate('2026-03', 25, 5)).toBe('2026-04-05');
    expect(invoiceDueDate('2026-01', 20, 31)).toBe('2026-01-31');
    expect(invoiceDueDate('2026-01', 31, 30)).toBe('2026-02-28');
  });

  it('cartão sem dias usa fechamento no fim do mês e vencimento dia 10', () => {
    expect(invoiceMonthFor('2026-04-29', null)).toBe('2026-04');
    expect(invoiceDueDate('2026-04', null, null)).toBe('2026-05-10');
  });

  it('soma meses', () => {
    expect(addMonthKey('2026-12', 1)).toBe('2027-01');
    expect(addMonthKey('2026-01', -1)).toBe('2025-12');
  });
});

describe('faturas do cartão', () => {
  it('soma compras, estornos e pagamentos por fatura', () => {
    const rows = [
      buy('2026-03-01', 1000),
      buy('2026-03-03', 500),
      buy('2026-03-02', 200, { type: 'INCOME' }),
      buy('2026-03-10', 300),
      pay('2026-03-12', 1300, { invoiceMonth: '2026-03' }),
      { ...buy('2026-03-02', 999), accountId: 'other' },
    ];
    const [mar, apr] = cardInvoices(card, rows, '2026-03-20');
    expect(mar).toMatchObject({
      month: '2026-03',
      chargesMinor: 1500,
      creditsMinor: 200,
      totalMinor: 1300,
      paidMinor: 1300,
      remainingMinor: 0,
      status: 'paid',
      dueDate: '2026-03-12',
    });
    expect(apr).toMatchObject({ totalMinor: 300, status: 'open' });
    expect(cardDebt([mar, apr])).toBe(300);
  });

  it('pagamento parcial deixa a fatura fechada com saldo; depois do vencimento, vencida', () => {
    const rows = [buy('2026-03-01', 1000), pay('2026-03-08', 400, { invoiceMonth: '2026-03' })];
    expect(cardInvoices(card, rows, '2026-03-10')[0]).toMatchObject({
      remainingMinor: 600,
      status: 'closed',
    });
    expect(cardInvoices(card, rows, '2026-03-13')[0].status).toBe('overdue');
  });

  it('pagamento sem mês quita a última fatura fechada', () => {
    expect(rowInvoiceMonth(pay('2026-03-08', 1), card)).toBe('2026-03');
    expect(rowInvoiceMonth(pay('2026-03-04', 1), card)).toBe('2026-02');
  });

  it('ignora faturas antes da primeira acompanhada e cobra o saldo inicial devido nela', () => {
    const invs = cardInvoices(
      { ...card, openingBalanceMinor: -800 },
      [buy('2026-01-10', 5000), buy('2026-04-02', 100)],
      '2026-03-01',
    );
    expect(invs.map((i) => [i.month, i.totalMinor])).toEqual([
      ['2026-03', 800],
      ['2026-04', 100],
    ]);
  });

  it('sem lançamentos nem início, mostra a fatura atual vazia', () => {
    const invs = cardInvoices({ ...card, invoicesSince: null }, [], '2026-03-07');
    expect(invs.map((i) => i.month)).toEqual(['2026-04']);
    expect(currentInvoice(invs, '2026-03-07')?.month).toBe('2026-04');
  });

  it('meses sem lançamento no meio aparecem zerados', () => {
    const invs = cardInvoices(card, [buy('2026-03-01', 10), buy('2026-05-01', 20)], '2026-03-01');
    expect(invs.map((i) => i.totalMinor)).toEqual([10, 0, 20]);
  });
});

describe('pagamentos pendentes', () => {
  it('no vencimento, descontando o já agendado; vencida vai para amanhã', () => {
    const rows = [
      buy('2026-03-01', 1000),
      buy('2026-03-10', 300),
      pay('2026-04-12', 100, { status: 'PROJECTED', invoiceMonth: '2026-04' }),
    ];
    const invs = cardInvoices(card, rows, '2026-03-20');
    expect(pendingInvoicePayments(invs, '2026-03-20')).toEqual([
      { month: '2026-03', date: '2026-03-21', amountMinor: 1000 },
      { month: '2026-04', date: '2026-04-12', amountMinor: 200 },
    ]);
  });
});

it('a fatura atual sempre aparece, mesmo sem compras recentes', () => {
  const invs = cardInvoices(card, [buy('2026-03-01', 10)], '2026-05-20');
  expect(invs.map((i) => i.month)).toEqual(['2026-03', '2026-04', '2026-05', '2026-06']);
});

it('parcelas no cartão caem em faturas seguidas', () => {
  expect(cardInstallmentPlan('2026-01-31', 1000, 3, 5)).toEqual([
    { index: 1, amountMinor: 334, occurredOn: '2026-01-31', invoiceMonth: '2026-02' },
    { index: 2, amountMinor: 333, occurredOn: '2026-02-28', invoiceMonth: '2026-03' },
    { index: 3, amountMinor: 333, occurredOn: '2026-03-31', invoiceMonth: '2026-04' },
  ]);
});
