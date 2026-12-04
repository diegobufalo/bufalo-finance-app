import { and, eq, isNull } from 'drizzle-orm';
import { occurrenceId } from '@/domain/recurrence';
import { exportData, importData, transactionsForCsv } from '../backup';
import {
  confirmOccurrence,
  addGoalMovement,
  addValuation,
  confirmTransaction,
  createGoal,
  markBudgetAlertsSent,
  saveBudget,
  createAccount,
  createAsset,
  createCardInstallments,
  createInstallments,
  createRecurrence,
  createTransaction,
  importStatement,
  deleteInstallments,
  deleteOccurrence,
  deleteRecurrence,
  deleteTransaction,
  editInstallments,
  editOccurrence,
  ensureSettings,
  payInvoice,
  type RecurrenceInput,
  startInvoiceTracking,
  updateRecurrence,
  updateTransaction,
} from '../mutations';
import { materializeRecurrences } from '../recurrence';
import {
  accounts,
  assetValuations,
  budgets,
  goalMovements,
  goals,
  recurrenceRules,
  settings,
  transactions,
  transactionSplits,
} from '../schema';
import { createTestDb } from './testDb';

let mockDb: Awaited<ReturnType<typeof createTestDb>>;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('@/lib/uuid', () => ({ uuid: () => require('node:crypto').randomUUID() }));

let brl: string;
let usd: string;

beforeEach(async () => {
  mockDb = await createTestDb();
  await ensureSettings();
  brl = await createAccount({ name: 'Carteira', type: 'WALLET', currency: 'BRL' });
  usd = await createAccount({ name: 'Conta US', type: 'BANK_CHECKING', currency: 'USD' });
});

const rule = (over: Partial<RecurrenceInput> = {}): RecurrenceInput => ({
  type: 'EXPENSE',
  accountId: brl,
  amountMinor: 1000,
  currency: 'BRL',
  frequency: 'MONTHLY',
  intervalCount: 1,
  startDate: '2026-01-31',
  description: 'Aluguel',
  ...over,
});

const rows = (ruleId?: string) =>
  mockDb
    .select()
    .from(transactions)
    .where(ruleId ? eq(transactions.recurrenceId, ruleId) : undefined)
    .orderBy(transactions.occurrenceDate)
    .all();

describe('materializeRecurrences', () => {
  it('grava as vencidas como previstas, no dia certo, sem duplicar', async () => {
    const id = await createRecurrence(rule());
    materializeRecurrences('2026-04-30');
    materializeRecurrences('2026-04-30');
    const got = rows(id);
    expect(got.map((r) => r.occurredOn)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
    expect(got.every((r) => r.status === 'PROJECTED')).toBe(true);
    expect(got[0].id).toBe(occurrenceId(id, '2026-01-31'));
  });

  it('não duplica mesmo se lastGeneratedDate se perder', async () => {
    const id = await createRecurrence(rule());
    materializeRecurrences('2026-02-28');
    mockDb.update(recurrenceRules).set({ lastGeneratedDate: null }).run();
    materializeRecurrences('2026-02-28');
    expect(rows(id)).toHaveLength(2);
  });

  it('respeita o número de vezes e põe n/N na descrição', async () => {
    const id = await createRecurrence(rule({ count: 2 }));
    materializeRecurrences('2026-12-31');
    expect(rows(id).map((r) => r.description)).toEqual(['Aluguel (1/2)', 'Aluguel (2/2)']);
  });

  it('o índice único impede duas linhas para a mesma ocorrência', async () => {
    const id = await createRecurrence(rule());
    materializeRecurrences('2026-01-31');
    expect(() =>
      mockDb
        .insert(transactions)
        .values({
          id: 'other',
          recurrenceId: id,
          occurrenceDate: '2026-01-31',
          accountId: brl,
          type: 'EXPENSE',
          amountMinor: 1,
          currency: 'BRL',
          occurredOn: '2026-01-31',
        })
        .run(),
    ).toThrow();
  });
});

describe('pagar automaticamente', () => {
  it('ocorrências vencidas já entram confirmadas', async () => {
    const id = await createRecurrence(rule({ autoConfirm: true }));
    materializeRecurrences('2026-03-15');
    expect(rows(id).map((r) => [r.occurrenceDate, r.status])).toEqual([
      ['2026-01-31', 'CONFIRMED'],
      ['2026-02-28', 'CONFIRMED'],
    ]);
  });

  it('ligar depois confirma as previstas até hoje', async () => {
    const id = await createRecurrence(rule({ startDate: '2026-01-31' }));
    materializeRecurrences('2026-03-15');
    expect(rows(id).every((r) => r.status === 'PROJECTED')).toBe(true);
    await updateRecurrence(id, rule({ autoConfirm: true }));
    expect(rows(id).every((r) => r.status === 'CONFIRMED')).toBe(true);
  });

  it('"esta e as próximas" mantém a opção na regra nova', async () => {
    const id = await createRecurrence(rule({ autoConfirm: true }));
    materializeRecurrences('2026-03-15');
    await editOccurrence('following', id, '2026-02-28', {
      type: 'EXPENSE',
      accountId: brl,
      amountMinor: 2000,
      currency: 'BRL',
      occurredOn: '2026-02-28',
      status: 'CONFIRMED',
    });
    const active = mockDb
      .select()
      .from(recurrenceRules)
      .where(isNull(recurrenceRules.deletedAt))
      .all();
    expect(active.map((r) => r.autoConfirm)).toEqual([true, true]);
  });
});

describe('ocorrências', () => {
  it('excluir "só esta" grava a ocorrência como excluída e a regra a pula', async () => {
    const id = await createRecurrence(rule());
    await deleteOccurrence('one', id, '2026-02-28');
    materializeRecurrences('2026-03-31');
    const got = rows(id);
    expect(got.map((r) => [r.occurrenceDate, r.deletedAt === null])).toEqual([
      ['2026-01-31', true],
      ['2026-02-28', false],
      ['2026-03-31', true],
    ]);
  });

  it('excluir "esta e as próximas" encerra a regra na véspera', async () => {
    const id = await createRecurrence(rule());
    materializeRecurrences('2026-03-31');
    await deleteOccurrence('following', id, '2026-02-28');
    const r = mockDb.select().from(recurrenceRules).where(eq(recurrenceRules.id, id)).get()!;
    expect(r.endDate).toBe('2026-02-27');
    const alive = rows(id).filter((x) => x.deletedAt === null);
    expect(alive.map((x) => x.occurrenceDate)).toEqual(['2026-01-31']);
  });

  it('excluir "esta e as próximas" na primeira exclui a regra', async () => {
    const id = await createRecurrence(rule());
    await deleteOccurrence('following', id, '2026-01-31');
    const r = mockDb.select().from(recurrenceRules).where(eq(recurrenceRules.id, id)).get()!;
    expect(r.deletedAt).not.toBeNull();
  });

  it('editar "só esta" muda só a ocorrência', async () => {
    const id = await createRecurrence(rule());
    materializeRecurrences('2026-02-28');
    await editOccurrence('one', id, '2026-02-28', {
      type: 'EXPENSE',
      accountId: brl,
      amountMinor: 1500,
      currency: 'BRL',
      occurredOn: '2026-02-27',
      status: 'CONFIRMED',
    });
    const got = rows(id);
    expect(got.map((r) => r.amountMinor)).toEqual([1000, 1500]);
    expect(got[1]).toMatchObject({ occurredOn: '2026-02-27', status: 'CONFIRMED' });
  });

  it('editar "esta e as próximas" divide a regra', async () => {
    const id = await createRecurrence(rule({ count: 6 }));
    materializeRecurrences('2026-03-31');
    await editOccurrence('following', id, '2026-02-28', {
      type: 'EXPENSE',
      accountId: brl,
      amountMinor: 2000,
      currency: 'BRL',
      description: 'Aluguel novo',
      occurredOn: '2026-02-28',
      status: 'PROJECTED',
    });
    const all = mockDb.select().from(recurrenceRules).all();
    expect(all).toHaveLength(2);
    const old = all.find((r) => r.id === id)!;
    const neu = all.find((r) => r.id !== id)!;
    expect(old).toMatchObject({ endDate: '2026-02-27', count: 6, amountMinor: 1000 });
    expect(neu).toMatchObject({ startDate: '2026-01-31', count: 6, amountMinor: 2000 });
    const moved = rows(neu.id);
    expect(moved.map((r) => [r.occurrenceDate, r.amountMinor, r.description])).toEqual([
      ['2026-02-28', 2000, 'Aluguel novo'],
      ['2026-03-31', 2000, 'Aluguel novo (3/6)'],
    ]);
    materializeRecurrences('2026-04-30');
    expect(rows(neu.id).map((r) => r.occurrenceDate)).toEqual([
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
    expect(rows(id)).toHaveLength(1);
  });

  it('editar "esta e as próximas" no futuro não gera nada antes da data', async () => {
    const id = await createRecurrence(rule({ startDate: '2099-01-31' }));
    await editOccurrence('following', id, '2099-03-31', {
      type: 'EXPENSE',
      accountId: brl,
      amountMinor: 5,
      currency: 'BRL',
      occurredOn: '2099-03-31',
    });
    const neu = mockDb
      .select()
      .from(recurrenceRules)
      .all()
      .find((r) => r.id !== id)!;
    expect(neu.lastGeneratedDate).toBe('2099-03-30');
    materializeRecurrences('2099-04-30');
    expect(rows(neu.id).map((r) => r.occurrenceDate)).toEqual(['2099-03-31', '2099-04-30']);
    expect(rows(id).map((r) => r.occurrenceDate)).toEqual(['2099-01-31', '2099-02-28']);
  });

  it('confirmar ocorrência futura grava com a data de hoje', async () => {
    const id = await createRecurrence(rule({ startDate: '2099-01-10' }));
    await confirmOccurrence(id, '2099-01-10');
    const [row] = rows(id);
    expect(row).toMatchObject({ status: 'CONFIRMED', occurrenceDate: '2099-01-10' });
    expect(row.occurredOn <= '2099-01-10').toBe(true);
  });

  it('excluir a regra remove só os previstos', async () => {
    const id = await createRecurrence(rule());
    materializeRecurrences('2026-02-28');
    await confirmTransaction(occurrenceId(id, '2026-01-31'));
    await deleteRecurrence(id);
    const alive = mockDb
      .select()
      .from(transactions)
      .where(and(eq(transactions.recurrenceId, id), isNull(transactions.deletedAt)))
      .all();
    expect(alive.map((r) => r.status)).toEqual(['CONFIRMED']);
  });
});

describe('lançamentos', () => {
  it('data futura vira prevista e lembra a última conta', async () => {
    const id = await createTransaction({
      type: 'EXPENSE',
      accountId: brl,
      amountMinor: 10,
      currency: 'BRL',
      occurredOn: '2099-01-01',
    });
    const row = mockDb.select().from(transactions).where(eq(transactions.id, id)).get()!;
    expect(row.status).toBe('PROJECTED');
    expect(mockDb.select().from(settings).get()!.lastAccountId).toBe(brl);
  });

  it('bloqueia transferência entre moedas diferentes', async () => {
    await expect(
      createTransaction({
        type: 'TRANSFER',
        accountId: usd,
        transferAccountId: brl,
        amountMinor: 10000,
        currency: 'USD',
        occurredOn: '2026-01-01',
      }),
    ).rejects.toThrow('same currency');
    expect(rows()).toHaveLength(0);
  });

  it('parcelado põe os centavos que sobram na primeira parcela', async () => {
    const id = await createInstallments({
      type: 'EXPENSE',
      accountId: brl,
      currency: 'BRL',
      startDate: '2026-01-10',
      description: 'TV',
      installments: 3,
      totalMinor: 1000,
      amountMinor: 0,
    });
    materializeRecurrences('2026-12-31');
    expect(rows(id).map((r) => [r.amountMinor, r.description])).toEqual([
      [334, 'TV (1/3)'],
      [333, 'TV (2/3)'],
      [333, 'TV (3/3)'],
    ]);
  });
});

describe('lançamento dividido', () => {
  const parts = (txId: string) =>
    mockDb
      .select()
      .from(transactionSplits)
      .where(and(eq(transactionSplits.transactionId, txId), isNull(transactionSplits.deletedAt)))
      .all()
      .map((s) => [s.categoryId, s.amountMinor]);

  const base = () => ({
    type: 'EXPENSE' as const,
    accountId: brl,
    amountMinor: 1000,
    currency: 'BRL' as const,
    occurredOn: '2026-01-10',
    categoryId: 'food',
  });

  it('grava as partes e deixa o lançamento sem categoria', async () => {
    const id = await createTransaction({
      ...base(),
      splits: [
        { categoryId: 'food', amountMinor: 700 },
        { categoryId: 'home', amountMinor: 300 },
      ],
    });
    expect(
      mockDb.select().from(transactions).where(eq(transactions.id, id)).get()!.categoryId,
    ).toBeNull();
    expect(parts(id)).toEqual([
      ['food', 700],
      ['home', 300],
    ]);
    expect(transactionsForCsv().map((r) => r.amountMinor)).toEqual([700, 300]);
  });

  it('editar troca as partes; sem divisão, volta a ter categoria', async () => {
    const id = await createTransaction({
      ...base(),
      splits: [
        { categoryId: 'food', amountMinor: 500 },
        { categoryId: 'home', amountMinor: 500 },
      ],
    });
    await updateTransaction(id, { ...base(), splits: null });
    expect(parts(id)).toEqual([]);
    expect(
      mockDb.select().from(transactions).where(eq(transactions.id, id)).get()!.categoryId,
    ).toBe('food');
  });

  it('recusa partes que não somam o total', async () => {
    await expect(
      createTransaction({
        ...base(),
        splits: [
          { categoryId: 'food', amountMinor: 500 },
          { categoryId: 'home', amountMinor: 400 },
        ],
      }),
    ).rejects.toThrow('split_sum_mismatch');
    expect(rows()).toHaveLength(0);
  });

  it('excluir o lançamento exclui as partes', async () => {
    const id = await createTransaction({
      ...base(),
      splits: [
        { categoryId: 'food', amountMinor: 500 },
        { categoryId: 'home', amountMinor: 500 },
      ],
    });
    await deleteTransaction(id);
    expect(parts(id)).toEqual([]);
  });
});

describe('cartão', () => {
  const account = (id: string) => mockDb.select().from(accounts).where(eq(accounts.id, id)).get()!;
  const tx = (id: string) =>
    mockDb.select().from(transactions).where(eq(transactions.id, id)).get()!;

  it('compra no cartão guarda o mês da fatura; pagamento guarda a fatura paga', async () => {
    const card = await createAccount({
      name: 'Cartão',
      type: 'BANK_CREDIT',
      currency: 'BRL',
      closingDay: 5,
      dueDay: 12,
    });
    expect(account(card).invoicesSince).toMatch(/^\d{4}-\d{2}$/);
    const buy = await createTransaction({
      type: 'EXPENSE',
      accountId: card,
      amountMinor: 500,
      currency: 'BRL',
      occurredOn: '2026-03-05',
    });
    expect(tx(buy).invoiceMonth).toBe('2026-04');

    const pay = await payInvoice({
      cardId: card,
      month: '2026-04',
      fromAccountId: brl,
      amountMinor: 200,
      occurredOn: '2026-04-10',
    });
    expect(tx(pay)).toMatchObject({
      type: 'TRANSFER',
      accountId: brl,
      transferAccountId: card,
      invoiceMonth: '2026-04',
      amountMinor: 200,
    });
  });

  it('compra parcelada no cartão grava as parcelas em faturas seguidas', async () => {
    const card = await createAccount({
      name: 'C',
      type: 'BANK_CREDIT',
      currency: 'BRL',
      closingDay: 5,
      dueDay: 12,
    });
    const group = await createCardInstallments({
      accountId: card,
      amountMinor: 1000,
      currency: 'BRL',
      description: 'TV',
      occurredOn: '2026-03-10',
      installments: 3,
    });
    const parts = () =>
      mockDb
        .select()
        .from(transactions)
        .where(and(eq(transactions.installmentGroupId, group), isNull(transactions.deletedAt)))
        .orderBy(transactions.installmentIndex)
        .all();
    expect(
      parts().map((r) => [r.installmentIndex, r.amountMinor, r.invoiceMonth, r.status]),
    ).toEqual([
      [1, 334, '2026-04', 'CONFIRMED'],
      [2, 333, '2026-05', 'CONFIRMED'],
      [3, 333, '2026-06', 'CONFIRMED'],
    ]);

    const second = parts()[1];
    await editInstallments('following', second.id, {
      type: 'EXPENSE',
      accountId: card,
      amountMinor: 300,
      currency: 'BRL',
      description: 'TV 50"',
      occurredOn: '2026-04-15',
    });
    expect(parts().map((r) => [r.amountMinor, r.description, r.occurredOn])).toEqual([
      [334, 'TV', '2026-03-10'],
      [300, 'TV 50"', '2026-04-15'],
      [300, 'TV 50"', '2026-05-10'],
    ]);

    await deleteInstallments('one', parts()[2].id);
    expect(parts()).toHaveLength(2);
    await deleteInstallments('all', parts()[0].id);
    expect(parts()).toHaveLength(0);
  });

  it('lançamento fora do cartão não tem fatura', async () => {
    const id = await createTransaction({
      type: 'EXPENSE',
      accountId: brl,
      amountMinor: 1,
      currency: 'BRL',
      occurredOn: '2026-03-05',
    });
    expect(tx(id).invoiceMonth).toBeNull();
  });

  it('cartão antigo passa a ser acompanhado a partir da fatura aberta', async () => {
    const card = await createAccount({
      name: 'C',
      type: 'BANK_CREDIT',
      currency: 'BRL',
      closingDay: 10,
    });
    mockDb.update(accounts).set({ invoicesSince: null }).where(eq(accounts.id, card)).run();
    startInvoiceTracking('2026-03-15');
    expect(account(card).invoicesSince).toBe('2026-04');
    expect(account(brl).invoicesSince).toBeNull();
  });
});

describe('patrimônios', () => {
  it('cria com o primeiro valor e guarda cada atualização', async () => {
    const car = await createAsset(
      { name: 'Carro', kind: 'VEHICLE', currency: 'BRL' },
      { valueMinor: 5000000, valuedOn: '2026-01-01' },
    );
    await addValuation(car, 4800000, '2026-06-01');
    const vals = mockDb
      .select()
      .from(assetValuations)
      .where(eq(assetValuations.assetId, car))
      .all()
      .map((v) => [v.valuedOn, v.valueMinor]);
    expect(vals).toEqual([
      ['2026-01-01', 5000000],
      ['2026-06-01', 4800000],
    ]);
  });

  it('ocorrência de recorrência herda o patrimônio da regra', async () => {
    const car = await createAsset({ name: 'Carro', kind: 'VEHICLE', currency: 'BRL' });
    const id = await createRecurrence(rule({ assetId: car, description: 'Seguro' }));
    materializeRecurrences('2026-02-28');
    expect(rows(id).map((r) => r.assetId)).toEqual([car, car]);
  });
});

describe('importar extrato', () => {
  it('cria, confirma o previsto e não duplica ao reimportar', async () => {
    const projectedId = await createTransaction({
      type: 'EXPENSE',
      accountId: brl,
      amountMinor: 8990,
      currency: 'BRL',
      occurredOn: '2099-01-01',
    });
    const item = (fitId: string, extra = {}) => ({
      fitId,
      externalId: `ofx:${brl}:${fitId}`,
      date: '2026-06-08',
      type: 'EXPENSE' as const,
      amountMinor: 8990,
      description: 'CONTA DE LUZ',
      categoryId: null,
      assetId: null,
      duplicate: false,
      projectedId: null,
      ...extra,
    });
    const items = [item('A1'), item('A2', { projectedId })];
    expect(importStatement(brl, 'BRL', items, null)).toEqual({ created: 1, confirmed: 1 });
    expect(importStatement(brl, 'BRL', items, null)).toEqual({ created: 0, confirmed: 0 });
    const projected = mockDb
      .select()
      .from(transactions)
      .where(eq(transactions.id, projectedId))
      .get()!;
    expect(projected).toMatchObject({ status: 'CONFIRMED', occurredOn: '2026-06-08' });
    expect(
      mockDb.select().from(transactions).where(eq(transactions.accountId, brl)).all(),
    ).toHaveLength(2);
  });
});

describe('metas', () => {
  it('caixinha guarda e retira; meta de emergência guarda os meses', async () => {
    const box = await createGoal({
      name: 'Viagem',
      kind: 'SAVING',
      accountId: brl,
      currency: 'BRL',
      monthlyContributionMinor: 0,
      emergencyMonths: 6,
    });
    await addGoalMovement(box, 1000, '2026-03-01');
    await addGoalMovement(box, -300, '2026-03-05');
    const saved = mockDb
      .select()
      .from(goalMovements)
      .all()
      .reduce((s, m) => s + m.amountMinor, 0);
    expect(saved).toBe(700);
    const row = mockDb.select().from(goals).where(eq(goals.id, box)).get()!;
    expect(row).toMatchObject({ monthlyContributionMinor: null, emergencyMonths: null });
  });
});

describe('orçamento', () => {
  it('salvar de novo no mesmo escopo troca o valor; só um mês cria outra linha', async () => {
    const base = {
      categoryId: 'food',
      currency: 'BRL' as const,
      month: '2026-03',
      scope: 'always' as const,
    };
    const a = await saveBudget({ ...base, amountMinor: 1000, rollover: true });
    const b = await saveBudget({ ...base, amountMinor: 1500, rollover: true });
    await saveBudget({ ...base, scope: 'month', month: '2026-12', amountMinor: 3000 });
    expect(b).toBe(a);
    const all = mockDb
      .select()
      .from(budgets)
      .all()
      .map((r) => [r.month, r.amountMinor, r.startMonth, r.rollover]);
    expect(all).toEqual([
      [null, 1500, '2026-03', true],
      ['2026-12', 3000, '2026-12', false],
    ]);
  });

  it('guarda só os avisos do mês atual', async () => {
    await markBudgetAlertsSent(['2026-02:food:warn'], '2026-02');
    await markBudgetAlertsSent(['2026-03:food:warn'], '2026-03');
    await markBudgetAlertsSent(['2026-03:food:over'], '2026-03');
    expect(JSON.parse(mockDb.select().from(settings).get()!.budgetAlertsSent!)).toEqual([
      '2026-03:food:warn',
      '2026-03:food:over',
    ]);
  });
});

describe('settings e backup', () => {
  it('instalação com contas já conta o primeiro uso como feito', async () => {
    expect(mockDb.select().from(settings).get()!.onboardingDone).toBe(false);
    mockDb.delete(settings).run();
    expect((await ensureSettings()).onboardingDone).toBe(true);
  });

  it('exporta e importa tudo, inclusive excluídos', async () => {
    const id = await createRecurrence(rule());
    await deleteOccurrence('one', id, '2026-01-31');
    const data = exportData();
    mockDb = await createTestDb();
    importData(data);
    expect(exportData()).toEqual(data);
    expect(data.transactions[0].deletedAt).not.toBeNull();
  });
});
