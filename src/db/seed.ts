import { count, eq } from 'drizzle-orm';
import { DEFAULT_CATEGORIES } from '@/constants/defaultCategories';
import type { CurrencyCode } from '@/domain/currency';
import { uuid } from '@/lib/uuid';
import { db } from './client';
import { SETTINGS_ID } from './mutations';
import { accounts, categories, settings } from './schema';

export type OnboardingInput = {
  locale: string;
  currency: CurrencyCode;
  openingBalanceMinor: number;
  /** Nome traduzido de cada categoria padrão, pela chave. */
  categoryName: (key: string) => string;
  walletName: string;
};

/**
 * Conclui o primeiro uso: grava idioma e moeda, cria as categorias padrão (se o banco ainda
 * não tem nenhuma) e a conta carteira com o saldo inicial (se ainda não há contas).
 */
export function completeOnboarding(input: OnboardingInput): void {
  db.transaction((t) => {
    const [{ value: catCount }] = t.select({ value: count() }).from(categories).all();
    if (catCount === 0) {
      t.insert(categories)
        .values(
          DEFAULT_CATEGORIES.map((c) => ({
            id: uuid(),
            name: input.categoryName(c.key),
            kind: c.kind,
            color: c.color,
            icon: c.icon,
            isDefault: true,
          })),
        )
        .run();
    }
    const [{ value: accCount }] = t.select({ value: count() }).from(accounts).all();
    if (accCount === 0) {
      t.insert(accounts)
        .values({
          id: uuid(),
          name: input.walletName,
          type: 'WALLET',
          currency: input.currency,
          openingBalanceMinor: input.openingBalanceMinor,
          color: '#2F9E6E',
          icon: 'wallet',
        })
        .run();
    }
    t.update(settings)
      .set({
        locale: input.locale,
        currency: input.currency,
        onboardingDone: true,
        updatedAt: new Date(),
      })
      .where(eq(settings.id, SETTINGS_ID))
      .run();
  });
}
