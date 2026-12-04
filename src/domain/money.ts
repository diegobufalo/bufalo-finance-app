import type { CurrencyCode } from './currency';

/**
 * Dinheiro é sempre guardado em centavos inteiros (colunas `*_minor`); só a exibição arredonda.
 * `locale` segue o idioma do app, não a moeda da conta (ex.: "US$ 10,00" em pt-BR,
 * "$10.00" em en).
 */

export function formatMoney(amountMinor: number, currency: CurrencyCode, locale = 'pt-BR'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amountMinor / 100);
}

/** Valor sem o símbolo da moeda. Ex.: 123456 -> "1.234,56" em pt-BR. */
export function formatAmount(amountMinor: number, locale = 'pt-BR'): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

/** Valor com sinal explícito. Ex.: "+ R$ 10,00" / "− R$ 10,00". */
export function formatSigned(
  amountMinor: number,
  currency: CurrencyCode,
  locale = 'pt-BR',
): string {
  const sign = amountMinor >= 0 ? '+' : '−';
  return `${sign} ${formatMoney(Math.abs(amountMinor), currency, locale)}`;
}

export const HIDDEN_DIGITS = '•••••';

/** Valor oculto: mantém o símbolo da moeda e troca os números por pontos. Ex.: "R$ •••••". */
export function formatHiddenMoney(currency: CurrencyCode, locale = 'pt-BR'): string {
  return formatMoney(0, currency, locale).replace(/\d[\d.,]*/, HIDDEN_DIGITS);
}

/**
 * Valor digitado no campo de dinheiro: cada dígito entra pela direita, como na maquininha
 * ("1", "12", "123" viram 0,01 / 0,12 / 1,23).
 */
export function digitsToMinor(text: string): number {
  const digits = text.replace(/\D/g, '').slice(0, 13);
  return digits ? Number.parseInt(digits, 10) : 0;
}

/**
 * Divide um total em `parts` parcelas inteiras que somam exatamente o total.
 * Os centavos que sobram vão para as primeiras parcelas.
 */
export function splitInstallments(totalMinor: number, parts: number): number[] {
  if (!Number.isInteger(parts) || parts < 1) throw new Error('parts must be a positive integer');
  const base = Math.floor(totalMinor / parts);
  const rest = totalMinor - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < rest ? 1 : 0));
}
