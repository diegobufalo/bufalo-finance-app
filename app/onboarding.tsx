import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MoneyInput, PickerField, PrimaryButton } from '@/components/form';
import { Card, Icon, ScrollScreen, Stack, Txt } from '@/components/ui';
import { completeOnboarding } from '@/db/seed';
import { CURRENCY_CODES, CURRENCY_SYMBOLS, type CurrencyCode } from '@/domain/currency';
import i18n, { type Language, LANGUAGE_NAMES, LANGUAGES, resolveLanguage } from '@/i18n';

/** Primeiro uso: idioma, moeda e saldo inicial da carteira. */
export default function OnboardingScreen() {
  const { t } = useTranslation();
  const [language, setLanguage] = useState<Language>(resolveLanguage('system'));
  const [currency, setCurrency] = useState<CurrencyCode>(language === 'pt-BR' ? 'BRL' : 'USD');
  const [opening, setOpening] = useState(0);

  function chooseLanguage(l: string) {
    setLanguage(l as Language);
    i18n.changeLanguage(l);
  }

  function start() {
    const fixed = i18n.getFixedT(language);
    completeOnboarding({
      locale: language === resolveLanguage('system') ? 'system' : language,
      currency,
      openingBalanceMinor: opening,
      categoryName: (key) => fixed(`categories.${key}`),
      walletName: fixed('walletName'),
    });
  }

  return (
    <ScrollScreen bottomInset={48}>
      <Stack $gap={8} style={{ alignItems: 'center', marginTop: 48, marginBottom: 16 }}>
        <Icon name="wallet" size={56} tone="primary" />
        <Txt $variant="title" $align="center" accessibilityRole="header">
          {t('onboarding.title')}
        </Txt>
        <Txt $variant="caption" $align="center">
          {t('onboarding.subtitle')}
        </Txt>
      </Stack>
      <Card style={{ gap: 16 }}>
        <PickerField
          label={t('onboarding.language')}
          items={LANGUAGES.map((l) => ({ label: LANGUAGE_NAMES[l], value: l }))}
          value={language}
          onSelect={chooseLanguage}
        />
        <PickerField
          label={t('onboarding.currency')}
          items={CURRENCY_CODES.map((c) => ({ label: `${CURRENCY_SYMBOLS[c]} · ${c}`, value: c }))}
          value={currency}
          onSelect={(v) => setCurrency(v as CurrencyCode)}
        />
        <MoneyInput
          testID="opening-balance"
          label={t('onboarding.openingBalance')}
          valueMinor={opening}
          onChangeMinor={setOpening}
          currency={currency}
        />
      </Card>
      <Txt $variant="caption" $align="center">
        {t('onboarding.backupWarning')}
      </Txt>
      <PrimaryButton testID="start" title={t('onboarding.start')} onPress={start} />
    </ScrollScreen>
  );
}
