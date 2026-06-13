import { count } from 'drizzle-orm';
import { DEFAULT_CATEGORIES } from '@/constants/defaultCategories';
import { uuid } from '@/lib/uuid';
import { db } from './client';
import { accounts, categories } from './schema';

/**
 * Popula dados padrão na primeira execução. Idempotente: cada bloco só insere
 * se a respectiva tabela estiver vazia.
 */
export async function seedDefaultsIfEmpty(): Promise<void> {
  await seedCategories();
  await seedAccounts();
}

async function seedCategories(): Promise<void> {
  const [{ value }] = await db.select({ value: count() }).from(categories);
  if (value > 0) return;
  await db.insert(categories).values(
    DEFAULT_CATEGORIES.map((c) => ({
      id: uuid(),
      name: c.name,
      kind: c.kind,
      color: c.color,
      icon: c.icon,
      isDefault: true,
    })),
  );
}

async function seedAccounts(): Promise<void> {
  const [{ value }] = await db.select({ value: count() }).from(accounts);
  if (value > 0) return;
  await db.insert(accounts).values({
    id: uuid(),
    name: 'Carteira',
    type: 'WALLET',
    currency: 'BRL',
    color: '#2EA043',
    icon: 'wallet',
  });
}
