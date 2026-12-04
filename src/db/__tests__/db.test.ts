import { and, eq, isNull } from 'drizzle-orm';
import { occurrenceId } from '@/domain/recurrence';
import { exportData, importData } from '../backup';
import {
  confirmOccurrence,
  confirmTransaction,
  createAccount,
  createInstallments,
  createRecurrence,
  createTransaction,
  deleteOccurrence,
  deleteRecurrence,
  editOccurrence,
  ensureSettings,
  type RecurrenceInput,
  updateRecurrence,
} from '../mutations';
import { materializeRecurrences } from '../recurrence';
import { recurrenceRules, settings, transactions } from '../schema';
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
