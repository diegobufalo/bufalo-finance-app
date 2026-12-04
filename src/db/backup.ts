import { type BackupData, type CsvTransaction } from '@/domain/backup';
import { db } from './client';
import { accounts, categories, recurrenceRules, transactions } from './schema';

const ms = (d: Date | null) => (d ? d.getTime() : null);
const date = (v: number | null) => (v === null ? null : new Date(v));

function audit<T extends { createdAt: Date; updatedAt: Date; deletedAt: Date | null }>(row: T) {
  return {
    ...row,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
    deletedAt: ms(row.deletedAt),
  };
}

/** Todas as linhas de todas as tabelas de dados, inclusive as excluídas. */
export function exportData(): BackupData {
  return {
    accounts: db.select().from(accounts).all().map(audit),
    categories: db.select().from(categories).all().map(audit),
    recurrenceRules: db
      .select()
      .from(recurrenceRules)
      .all()
      .map(({ dayOfMonth: _dm, dayOfWeek: _dw, ...r }) => audit(r)),
    transactions: db.select().from(transactions).all().map(audit),
  };
}

/** Substitui todos os dados pelos do backup, numa única transação. */
export function importData(data: BackupData): void {
  const back = <T extends { createdAt: number; updatedAt: number; deletedAt: number | null }>(
    r: T,
  ) => ({
    ...r,
    createdAt: new Date(r.createdAt),
    updatedAt: new Date(r.updatedAt),
    deletedAt: date(r.deletedAt),
  });
  db.transaction((t) => {
    t.delete(transactions).run();
    t.delete(recurrenceRules).run();
    t.delete(categories).run();
    t.delete(accounts).run();
    for (const r of data.accounts) t.insert(accounts).values(back(r)).run();
    for (const r of data.categories) t.insert(categories).values(back(r)).run();
    for (const r of data.recurrenceRules) t.insert(recurrenceRules).values(back(r)).run();
    for (const r of data.transactions) t.insert(transactions).values(back(r)).run();
  });
}

/** Lançamentos não excluídos com nomes de conta e categoria, do mais novo ao mais antigo. */
export function transactionsForCsv(): CsvTransaction[] {
  const accs = new Map(
    db
      .select()
      .from(accounts)
      .all()
      .map((a) => [a.id, a.name]),
  );
  const cats = new Map(
    db
      .select()
      .from(categories)
      .all()
      .map((c) => [c.id, c.name]),
  );
  return db
    .select()
    .from(transactions)
    .all()
    .filter((t) => t.deletedAt === null)
    .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
    .map((t) => ({
      occurredOn: t.occurredOn,
      type: t.type,
      status: t.status,
      amountMinor: t.amountMinor,
      currency: t.currency,
      account: accs.get(t.accountId) ?? '',
      destination: t.transferAccountId ? (accs.get(t.transferAccountId) ?? '') : null,
      category: t.categoryId ? (cats.get(t.categoryId) ?? null) : null,
      description: t.description,
    }));
}
