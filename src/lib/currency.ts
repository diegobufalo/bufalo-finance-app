export type CurrencyCode = 'BRL' | 'USD' | 'EUR';

export const CURRENCIES: Record<
  CurrencyCode,
  { code: CurrencyCode; label: string; symbol: string; locale: string }
> = {
  BRL: { code: 'BRL', label: 'Real', symbol: 'R$', locale: 'pt-BR' },
  USD: { code: 'USD', label: 'Dólar', symbol: '$', locale: 'en-US' },
  EUR: { code: 'EUR', label: 'Euro', symbol: '€', locale: 'de-DE' },
};

export const CURRENCY_LIST = Object.values(CURRENCIES);
