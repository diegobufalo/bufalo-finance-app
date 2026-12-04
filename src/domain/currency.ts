export type CurrencyCode = 'BRL' | 'USD' | 'EUR';

export const CURRENCY_CODES: CurrencyCode[] = ['BRL', 'USD', 'EUR'];

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  BRL: 'R$',
  USD: '$',
  EUR: '€',
};

export function isCurrencyCode(v: unknown): v is CurrencyCode {
  return typeof v === 'string' && (CURRENCY_CODES as string[]).includes(v);
}
