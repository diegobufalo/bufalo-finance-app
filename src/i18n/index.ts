import { enUS, ptBR } from 'date-fns/locale';
import { format, parseISO } from 'date-fns';
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { useMemo } from 'react';
import { initReactI18next, useTranslation } from 'react-i18next';
import type { CurrencyCode } from '@/domain/currency';
import type { ISODate } from '@/domain/dates';
import { formatMoney, formatSigned } from '@/domain/money';
import en from './en.json';
import ptBRStrings from './pt-BR.json';

export type Language = 'pt-BR' | 'en';
export const LANGUAGES: Language[] = ['pt-BR', 'en'];
export const LANGUAGE_NAMES: Record<Language, string> = {
  'pt-BR': 'Português (Brasil)',
  en: 'English',
};

/** Idioma efetivo: o escolhido nas configurações ou, com 'system', o do aparelho. */
export function resolveLanguage(setting: string | undefined | null): Language {
  if (setting === 'pt-BR' || setting === 'en') return setting;
  const tag = getLocales()[0]?.languageTag ?? 'pt-BR';
  return tag.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en';
}

// eslint-disable-next-line import/no-named-as-default-member
i18n.use(initReactI18next).init({
  resources: { 'pt-BR': { translation: ptBRStrings }, en: { translation: en } },
  lng: resolveLanguage('system'),
  fallbackLng: 'pt-BR',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;

const DATE_LOCALES = { 'pt-BR': ptBR, en: enUS };

/** Formatação de valores e datas no idioma atual. */
export function useFormat() {
  const { t, i18n: inst } = useTranslation();
  const lang = (inst.language as Language) ?? 'pt-BR';
  return useMemo(() => {
    const locale = DATE_LOCALES[lang] ?? ptBR;
    const fmt = (iso: ISODate, pattern: string) => format(parseISO(iso), pattern, { locale });
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    return {
      lang,
      money: (minor: number, currency: string) =>
        formatMoney(minor, currency as CurrencyCode, lang),
      signed: (minor: number, currency: string) =>
        formatSigned(minor, currency as CurrencyCode, lang),
      date: (iso: ISODate) => fmt(iso, t('formats.date')),
      longDate: (iso: ISODate) => fmt(iso, t('formats.longDate')),
      monthYear: (iso: ISODate) => cap(fmt(iso, t('formats.monthYear'))),
      dayHeader: (iso: ISODate) => cap(fmt(iso, t('formats.dayHeader'))),
      monthShort: (iso: ISODate) => cap(fmt(iso, t('formats.monthShort'))),
    };
  }, [lang, t]);
}
