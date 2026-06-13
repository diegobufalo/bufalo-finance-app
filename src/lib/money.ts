import { CURRENCIES, type CurrencyCode } from './currency';

/**
 * Dinheiro é sempre armazenado em centavos (inteiro) — `*_minor` no schema.
 * Estas funções convertem entre centavos e a representação de exibição.
 */

/** Formata centavos para string monetária localizada. Ex.: 123456 BRL -> "R$ 1.234,56". */
export function formatMoney(amountMinor: number, currency: CurrencyCode = 'BRL'): string {
  const { locale } = CURRENCIES[currency];
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).format(amountMinor / 100);
}

/** Formata sem o símbolo da moeda. Ex.: 123456 -> "1.234,56". */
export function formatAmount(amountMinor: number, currency: CurrencyCode = 'BRL'): string {
  const { locale } = CURRENCIES[currency];
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

/** Converte um valor digitado pelo usuário (ex.: "1234,56" ou "1234.56") para centavos. */
export function parseMoneyToMinor(input: string): number {
  if (!input) return 0;
  const normalized = input
    .replace(/[^\d.,-]/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '') // remove separador de milhar
    .replace(',', '.');
  const value = Number.parseFloat(normalized);
  if (Number.isNaN(value)) return 0;
  return Math.round(value * 100);
}
