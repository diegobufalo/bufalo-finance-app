import { type BackupData, type CsvTransaction } from '@/domain/backup';
import { categoryAmounts, groupSplits } from '@/domain/splits';
import { db } from './client';
import {
  accounts,
  assets,
  assetValuations,
  budgets,
  categories,
  goalMovements,
  goals,
  recurrenceRules,
  transactions,
  transactionSplits,
} from './schema';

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
    transactionSplits: db.select().from(transactionSplits).all().map(audit),
    assets: db.select().from(assets).all().map(audit),
    assetValuations: db.select().from(assetValuations).all().map(audit),
    budgets: db.select().from(budgets).all().map(audit),
    goals: db.select().from(goals).all().map(audit),
    goalMovements: db.select().from(goalMovements).all().map(audit),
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
    t.delete(transactionSplits).run();
    t.delete(assetValuations).run();
    t.delete(assets).run();
    t.delete(budgets).run();
    t.delete(goalMovements).run();
    t.delete(goals).run();
    t.delete(transactions).run();
    t.delete(recurrenceRules).run();
    t.delete(categories).run();
    t.delete(accounts).run();
    for (const r of data.accounts) t.insert(accounts).values(back(r)).run();
    for (const r of data.categories) t.insert(categories).values(back(r)).run();
    for (const r of data.recurrenceRules) t.insert(recurrenceRules).values(back(r)).run();
    for (const r of data.transactions) t.insert(transactions).values(back(r)).run();
    for (const r of data.transactionSplits) t.insert(transactionSplits).values(back(r)).run();
    for (const r of data.assets) t.insert(assets).values(back(r)).run();
    for (const r of data.assetValuations) t.insert(assetValuations).values(back(r)).run();
    for (const r of data.budgets) t.insert(budgets).values(back(r)).run();
    for (const r of data.goals) t.insert(goals).values(back(r)).run();
    for (const r of data.goalMovements) t.insert(goalMovements).values(back(r)).run();
  });
}

/**
 * Lançamentos não excluídos com nomes de conta e categoria, do mais novo ao mais antigo. Um
 * lançamento dividido sai em uma linha por categoria, com o valor da parte.
 */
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
  const splits = groupSplits(
    db
      .select()
      .from(transactionSplits)
      .all()
      .filter((s) => s.deletedAt === null),
  );
  return db
    .select()
    .from(transactions)
    .all()
    .filter((t) => t.deletedAt === null)
    .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
    .flatMap((t) =>
      categoryAmounts(t, splits.get(t.id)).map((part) => ({
        occurredOn: t.occurredOn,
        type: t.type,
        status: t.status,
        amountMinor: part.amountMinor,
        currency: t.currency,
        account: accs.get(t.accountId) ?? '',
        destination: t.transferAccountId ? (accs.get(t.transferAccountId) ?? '') : null,
        category: part.categoryId ? (cats.get(part.categoryId) ?? null) : null,
        description: t.description,
      })),
    );
}
