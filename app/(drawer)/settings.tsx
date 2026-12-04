import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { showMessage } from '@/components/dialogs';
import { PickerField, Segmented, SwitchField } from '@/components/form';
import type { ThemeSetting } from '@/components/ThemeProvider';
import { Card, Row, ScrollScreen, SectionTitle, Txt } from '@/components/ui';
import { updateSettings } from '@/db/mutations';
import { useSettings } from '@/db/queries';
import { CURRENCY_CODES, CURRENCY_SYMBOLS } from '@/domain/currency';
import { LANGUAGE_NAMES, LANGUAGES } from '@/i18n';
import { canLock } from '@/lib/lock';
import { requestReminderPermission } from '@/lib/reminders';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const settings = useSettings();
  if (!settings) return null;

  async function toggleLock(on: boolean) {
    if (on && !(await canLock())) return showMessage(t('settings.lockUnavailable'));
    await updateSettings({ lockEnabled: on });
  }

  async function toggleReminders(on: boolean) {
    if (on && !(await requestReminderPermission()))
      return showMessage(t('settings.remindersDenied'));
    await updateSettings({ remindersEnabled: on });
  }

  return (
    <ScrollScreen bottomInset={32}>
      <Card style={{ gap: 16 }}>
        <PickerField
          label={t('settings.currency')}
          hint={t('settings.currencyHint')}
          items={CURRENCY_CODES.map((c) => ({ label: `${CURRENCY_SYMBOLS[c]} · ${c}`, value: c }))}
          value={settings.currency}
          onSelect={(v) => updateSettings({ currency: v })}
        />
        <PickerField
          label={t('settings.language')}
          items={[
            { label: t('settings.languageSystem'), value: 'system' },
            ...LANGUAGES.map((l) => ({ label: LANGUAGE_NAMES[l], value: l })),
          ]}
          value={settings.locale}
          onSelect={(v) => updateSettings({ locale: v })}
        />
        <Segmented<ThemeSetting>
          label={t('settings.theme')}
          options={(['system', 'light', 'dark'] as const).map((v) => ({
            label: t(`settings.themes.${v}`),
            value: v,
          }))}
          value={settings.theme as ThemeSetting}
          onChange={(v) => updateSettings({ theme: v })}
        />
      </Card>

      <SectionTitle>{t('settings.budget')}</SectionTitle>
      <Card style={{ gap: 16 }}>
        <SwitchField
          label={t('settings.budgetProjected')}
          hint={t('settings.budgetProjectedHint')}
          value={settings.budgetIncludesProjected}
          onChange={(v) => updateSettings({ budgetIncludesProjected: v })}
        />
        <SwitchField
          label={t('settings.spendableBudget')}
          hint={t('settings.spendableBudgetHint')}
          value={settings.spendableIncludesBudget}
          onChange={(v) => updateSettings({ spendableIncludesBudget: v })}
        />
      </Card>

      <SectionTitle>{t('settings.security')}</SectionTitle>
      <Card style={{ gap: 16 }}>
        <SwitchField
          label={t('settings.lock')}
          hint={t('settings.lockHint')}
          value={settings.lockEnabled}
          onChange={toggleLock}
        />
        <SwitchField
          label={t('settings.reminders')}
          hint={t('settings.remindersHint')}
          value={settings.remindersEnabled}
          onChange={toggleReminders}
        />
      </Card>

      <SectionTitle>{t('settings.about')}</SectionTitle>
      <Card>
        <Row $between>
          <Txt>{t('settings.version')}</Txt>
          <Txt $variant="caption">{Constants.expoConfig?.version ?? '1.0.0'}</Txt>
        </Row>
        <Row $between>
          <Txt>{t('settings.storage')}</Txt>
          <Txt $variant="caption">{t('settings.storageLocal')}</Txt>
        </Row>
      </Card>
    </ScrollScreen>
  );
}
