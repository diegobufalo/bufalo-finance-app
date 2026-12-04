import { Stack as RouterStack, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { confirmDestructive } from '@/components/dialogs';
import {
  DangerButton,
  DateField,
  FormBody,
  HeaderSaveButton,
  MoneyInput,
  PickerField,
  PrimaryButton,
  SecondaryButton,
  Segmented,
  SwitchField,
  TextField,
} from '@/components/form';
import { useAppTheme } from '@/components/ThemeProvider';
import { Txt } from '@/components/ui';
import {
  createRecurrence,
  deleteRecurrence,
  type RecurrenceInput,
  setRecurrenceActive,
  updateRecurrence,
} from '@/db/mutations';
import { useAccounts, useAssets, useCategories, useRecurrence, useSettings } from '@/db/queries';
import { materializeRecurrences } from '@/db/recurrence';
import type { CurrencyCode } from '@/domain/currency';
import { type ISODate, todayISO } from '@/domain/dates';
import type { Frequency } from '@/domain/recurrence';
import { firstError, recurrenceSchema } from '@/domain/schemas';

type Kind = 'INCOME' | 'EXPENSE';
type EndMode = 'never' | 'date' | 'count';

export type RecurrencePrefill = {
  accountId?: string;
  categoryId?: string;
  amountMinor?: number;
  description?: string;
  frequency?: Frequency;
  startDate?: ISODate;
};

export function RecurrenceForm({
  recurrenceId,
  prefill,
}: {
  recurrenceId?: string;
  /** Valores iniciais de uma regra nova (ex.: assinatura encontrada nos lançamentos). */
  prefill?: RecurrencePrefill;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const editing = !!recurrenceId;
  const { data: existing } = useRecurrence(recurrenceId);
  const { data: accounts } = useAccounts();
  const settings = useSettings();

  const [type, setType] = useState<Kind>('EXPENSE');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [amountMinor, setAmountMinor] = useState(0);
  const [frequency, setFrequency] = useState<Frequency>('MONTHLY');
  const [interval, setIntervalCount] = useState('1');
  const [startDate, setStartDate] = useState<ISODate>(todayISO());
  const [endMode, setEndMode] = useState<EndMode>('never');
  const [endDate, setEndDate] = useState<ISODate>(todayISO());
  const [count, setCount] = useState('12');
  const [description, setDescription] = useState('');
  const [autoConfirm, setAutoConfirm] = useState(false);
  const [assetId, setAssetId] = useState<string | null>(null);
  const assets = useAssets();
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const { data: categories } = useCategories(type);
  const row = existing?.[0];

  // Preenche os campos uma vez, quando os dados chegam (atualização durante o render).
  if (!loaded) hydrate();
  function hydrate() {
    if (!editing) {
      if (!accounts || !settings) return;
      setAccountId(
        (
          accounts.find((a) => a.id === prefill?.accountId) ??
          accounts.find((a) => a.id === settings.lastAccountId) ??
          accounts[0]
        )?.id ?? null,
      );
      if (prefill?.categoryId) setCategoryId(prefill.categoryId);
      if (prefill?.amountMinor) setAmountMinor(prefill.amountMinor);
      if (prefill?.description) setDescription(prefill.description);
      if (prefill?.frequency) setFrequency(prefill.frequency);
      if (prefill?.startDate) setStartDate(prefill.startDate);
      setLoaded(true);
      return;
    }
    if (!row) return;
    setType(row.type);
    setAccountId(row.accountId);
    setCategoryId(row.categoryId ?? null);
    setAmountMinor(row.amountMinor);
    setFrequency(row.frequency);
    setIntervalCount(String(row.intervalCount));
    setStartDate(row.startDate);
    if (row.count) {
      setEndMode('count');
      setCount(String(row.count));
    } else if (row.endDate) {
      setEndMode('date');
      setEndDate(row.endDate);
    }
    setDescription(row.description ?? '');
    setAutoConfirm(row.autoConfirm);
    setAssetId(row.assetId ?? null);
    setLoaded(true);
  }

  const selectedAccount = accounts?.find((a) => a.id === accountId);
  const currency = (selectedAccount?.currency ?? 'BRL') as CurrencyCode;

  async function handleSave() {
    const input: RecurrenceInput = {
      type,
      accountId: accountId ?? '',
      categoryId,
      description: description.trim() || null,
      amountMinor,
      currency,
      frequency,
      intervalCount: Number.parseInt(interval, 10) || 0,
      startDate,
      endDate: endMode === 'date' ? endDate : null,
      count: endMode === 'count' ? Number.parseInt(count, 10) || 0 : null,
      autoConfirm,
      assetId,
    };
    const err = firstError(recurrenceSchema.safeParse(input));
    if (err) return setError(err);
    if (editing && recurrenceId) await updateRecurrence(recurrenceId, input);
    else await createRecurrence(input);
    materializeRecurrences();
    router.back();
  }

  async function handleDelete() {
    if (!recurrenceId) return;
    if (!(await confirmDestructive(t('recurrence.deleteTitle'), t('recurrence.deleteMessage'))))
      return;
    await deleteRecurrence(recurrenceId);
    router.back();
  }

  async function togglePause() {
    if (!recurrenceId || !row) return;
    await setRecurrenceActive(recurrenceId, !row.active);
    if (!row.active) materializeRecurrences();
    router.back();
  }

  return (
    <>
      <RouterStack.Screen
        options={{
          title: editing ? t('recurrence.editTitle') : t('recurrence.newTitle'),
          headerRight: () => <HeaderSaveButton onPress={handleSave} />,
        }}
      />
      <FormBody>
        {editing ? <Txt $variant="caption">{t('recurrence.editNote')}</Txt> : null}
        <Segmented<Kind>
          options={[
            { label: t('tx.expense'), value: 'EXPENSE', color: theme.colors.expense },
            { label: t('tx.income'), value: 'INCOME', color: theme.colors.income },
          ]}
          value={type}
          onChange={(v) => {
            setType(v);
            setCategoryId(null);
          }}
        />
        <MoneyInput
          label={t('tx.amount')}
          valueMinor={amountMinor}
          onChangeMinor={setAmountMinor}
          currency={currency}
          error={error === 'amount_required' ? t('errors.amount_required') : null}
        />
        <PickerField
          label={t('tx.account')}
          items={(accounts ?? []).map((a) => ({
            label: `${a.name} · ${a.currency}`,
            value: a.id,
            icon: a.icon,
            color: a.color,
          }))}
          value={accountId}
          onSelect={setAccountId}
          placeholder={t('tx.selectAccount')}
        />
        <PickerField
          label={t('tx.category')}
          items={(categories ?? []).map((c) => ({
            label: c.name,
            value: c.id,
            icon: c.icon,
            color: c.color,
          }))}
          value={categoryId}
          onSelect={setCategoryId}
          placeholder={t('list.noCategory')}
        />
        <Segmented<Frequency>
          label={t('recurrence.frequency')}
          options={(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const).map((v) => ({
            label: t(`recurrence.freq.${v}`),
            value: v,
          }))}
          value={frequency}
          onChange={setFrequency}
        />
        <TextField
          label={t('recurrence.every')}
          value={interval}
          onChangeText={setIntervalCount}
          keyboardType="number-pad"
          maxLength={3}
          hint={t('recurrence.everyHint')}
          error={error === 'interval_invalid' ? t('errors.interval_invalid') : null}
        />
        <DateField label={t('recurrence.start')} value={startDate} onChange={setStartDate} />
        <Segmented<EndMode>
          label={t('recurrence.ends')}
          options={[
            { label: t('recurrence.endNever'), value: 'never' },
            { label: t('recurrence.endDate'), value: 'date' },
            { label: t('recurrence.endCount'), value: 'count' },
          ]}
          value={endMode}
          onChange={setEndMode}
        />
        {endMode === 'date' ? (
          <DateField
            label={t('recurrence.endDateLabel')}
            value={endDate}
            onChange={setEndDate}
            error={error === 'end_before_start' ? t('errors.end_before_start') : null}
          />
        ) : null}
        {endMode === 'count' ? (
          <TextField
            label={t('recurrence.countLabel')}
            value={count}
            onChangeText={setCount}
            keyboardType="number-pad"
            maxLength={4}
            error={error === 'count_invalid' ? t('errors.count_invalid') : null}
          />
        ) : null}
        <SwitchField
          testID="auto-confirm"
          label={t(type === 'INCOME' ? 'recurrence.autoReceive' : 'recurrence.autoPay')}
          hint={t('recurrence.autoConfirmHint')}
          value={autoConfirm}
          onChange={setAutoConfirm}
        />
        <TextField
          label={t('tx.description')}
          value={description}
          onChangeText={setDescription}
          placeholder={t('tx.descriptionPlaceholder')}
          maxLength={200}
        />
        {assets.length > 0 ? (
          <PickerField
            label={t('asset.field')}
            items={[
              { label: t('asset.none'), value: '' },
              ...assets.map((a) => ({ label: a.name, value: a.id, icon: a.icon, color: a.color })),
            ]}
            value={assetId ?? ''}
            onSelect={(v) => setAssetId(v || null)}
            placeholder={t('asset.none')}
          />
        ) : null}
        {error &&
        !['amount_required', 'interval_invalid', 'end_before_start', 'count_invalid'].includes(
          error,
        ) ? (
          <Txt $tone="expense">{t(`errors.${error}`)}</Txt>
        ) : null}
        <PrimaryButton
          title={editing ? t('tx.saveChanges') : t('recurrence.create')}
          onPress={handleSave}
          color={type === 'INCOME' ? theme.colors.income : theme.colors.expense}
        />
        {editing && row ? (
          <SecondaryButton
            title={row.active ? t('recurrence.pause') : t('recurrence.resume')}
            icon={row.active ? 'pause-circle-outline' : 'play-circle-outline'}
            onPress={togglePause}
          />
        ) : null}
        {editing ? <DangerButton title={t('recurrence.delete')} onPress={handleDelete} /> : null}
      </FormBody>
    </>
  );
}
