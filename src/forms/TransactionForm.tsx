import { Stack as RouterStack, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { chooseScope, confirmDestructive } from '@/components/dialogs';
import {
  DangerButton,
  DateField,
  FormBody,
  HeaderSaveButton,
  MoneyInput,
  PickerField,
  PrimaryButton,
  Segmented,
  SwitchField,
  TextField,
} from '@/components/form';
import { useAppTheme } from '@/components/ThemeProvider';
import { Txt } from '@/components/ui';
import {
  createInstallments,
  createTransaction,
  deleteOccurrence,
  deleteTransaction,
  editOccurrence,
  type TransactionInput,
  updateTransaction,
} from '@/db/mutations';
import {
  useAccounts,
  useCategories,
  useRecurrence,
  useSettings,
  useTransaction,
} from '@/db/queries';
import { TransferCurrencyError } from '@/domain/balance';
import type { CurrencyCode } from '@/domain/currency';
import { type ISODate, todayISO } from '@/domain/dates';
import { splitInstallments } from '@/domain/money';
import { firstError, transactionSchema } from '@/domain/schemas';
import { useFormat } from '@/i18n';
import { captureError } from '@/lib/sentry';

type TxType = 'INCOME' | 'EXPENSE' | 'TRANSFER';

export type TransactionFormProps = {
  transactionId?: string;
  initialType?: TxType;
  /** Ocorrência de recorrência ainda não gravada (data futura). */
  occurrence?: { ruleId: string; date: ISODate };
  /** Novo lançamento preenchido a partir de outro, com a data de hoje. */
  copyFromId?: string;
};

export function TransactionForm({
  transactionId,
  initialType = 'EXPENSE',
  occurrence,
  copyFromId,
}: TransactionFormProps) {
  const { t } = useTranslation();
  const f = useFormat();
  const theme = useAppTheme();
  const today = todayISO();
  const editing = !!transactionId;

  const { data: existing } = useTransaction(transactionId);
  const { data: copyRows } = useTransaction(copyFromId);
  const { data: ruleRows } = useRecurrence(occurrence?.ruleId);
  const { data: accounts } = useAccounts();
  const settings = useSettings();

  const [type, setType] = useState<TxType>(initialType);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [transferAccountId, setTransferAccountId] = useState<string | null>(null);
  const [rawCategoryId, setCategoryId] = useState<string | null>(null);
  const [amountMinor, setAmountMinor] = useState(0);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState<ISODate>(occurrence?.date ?? today);
  const [projected, setProjected] = useState((occurrence?.date ?? today) > today);
  const [projectedTouched, setProjectedTouched] = useState(false);
  const [installments, setInstallments] = useState(false);
  const [installmentsCount, setInstallmentsCount] = useState('2');
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const { data: categories } = useCategories(type === 'TRANSFER' ? undefined : type);

  const row = existing?.[0];
  /** Ocorrência de recorrência que este formulário edita (gravada ou não). */
  const ruleOccurrence = useMemo(() => {
    if (occurrence) return occurrence;
    if (row?.recurrenceId && row.occurrenceDate)
      return { ruleId: row.recurrenceId, date: row.occurrenceDate };
    return null;
  }, [occurrence, row]);

  // Preenche os campos uma vez, quando os dados chegam (atualização durante o render): do
  // lançamento editado, da ocorrência da regra, do lançamento copiado ou das últimas escolhas.
  if (!loaded) hydrate();
  function hydrate() {
    if (editing) {
      if (!row) return;
      setType(row.type);
      setAccountId(row.accountId);
      setTransferAccountId(row.transferAccountId ?? null);
      setCategoryId(row.categoryId ?? null);
      setAmountMinor(row.amountMinor);
      setDescription(row.description ?? '');
      setDate(row.occurredOn);
      setProjected(row.status === 'PROJECTED');
    } else if (occurrence) {
      const rule = ruleRows?.[0];
      if (!rule) return;
      setType(rule.type);
      setAccountId(rule.accountId);
      setCategoryId(rule.categoryId ?? null);
      setAmountMinor(rule.amountMinor);
      setDescription(rule.description ?? '');
    } else if (copyFromId) {
      const src = copyRows?.[0];
      if (!src) return;
      setType(src.type);
      setAccountId(src.accountId);
      setTransferAccountId(src.transferAccountId ?? null);
      setCategoryId(src.categoryId ?? null);
      setAmountMinor(src.amountMinor);
      setDescription(src.description ?? '');
    } else {
      if (!accounts || !settings) return;
      const last = accounts.find((a) => a.id === settings.lastAccountId) ?? accounts[0];
      setAccountId(last?.id ?? null);
      const lastCat =
        type === 'INCOME' ? settings.lastIncomeCategoryId : settings.lastExpenseCategoryId;
      setCategoryId(type === 'TRANSFER' ? null : (lastCat ?? null));
    }
    setLoaded(true);
  }

  // Categoria lembrada que foi excluída não conta como selecionada.
  const categoryId =
    rawCategoryId && categories && !editing && !categories.some((c) => c.id === rawCategoryId)
      ? null
      : rawCategoryId;

  const selectedAccount = accounts?.find((a) => a.id === accountId);
  const currency = (selectedAccount?.currency ?? row?.currency ?? 'BRL') as CurrencyCode;
  const isTransfer = type === 'TRANSFER';
  const canInstall = !editing && !occurrence && type === 'EXPENSE';
  const count = Math.max(0, Number.parseInt(installmentsCount, 10) || 0);

  function changeDate(d: ISODate) {
    setDate(d);
    if (!projectedTouched) setProjected(d > today);
  }

  function changeAccount(id: string) {
    setAccountId(id);
    const acc = accounts?.find((a) => a.id === id);
    const dest = accounts?.find((a) => a.id === transferAccountId);
    if (dest && acc && (dest.currency !== acc.currency || dest.id === acc.id))
      setTransferAccountId(null);
  }

  function changeType(v: TxType) {
    setType(v);
    if (!settings || editing) return setCategoryId(null);
    const lastCat = v === 'INCOME' ? settings.lastIncomeCategoryId : settings.lastExpenseCategoryId;
    setCategoryId(v === 'TRANSFER' ? null : (lastCat ?? null));
  }

  const input: TransactionInput = {
    type,
    accountId: accountId ?? '',
    transferAccountId,
    categoryId,
    amountMinor,
    currency,
    description: description.trim() || null,
    occurredOn: date,
    status: projected ? 'PROJECTED' : 'CONFIRMED',
  };
  const validation = firstError(transactionSchema.safeParse(input));
  const installmentsInvalid = canInstall && installments && count < 2;
  const valid = !validation && !installmentsInvalid;

  async function handleSave() {
    if (!valid || !accountId) {
      setError(validation ?? (installmentsInvalid ? 'count_invalid' : 'invalid'));
      return;
    }
    setError(null);
    try {
      if (canInstall && installments) {
        await createInstallments({
          type: 'EXPENSE',
          accountId,
          categoryId,
          description: input.description,
          currency,
          startDate: date,
          amountMinor,
          totalMinor: amountMinor,
          installments: count,
        });
      } else if (ruleOccurrence) {
        const scope = await chooseScope('edit');
        if (!scope) return;
        await editOccurrence(scope, ruleOccurrence.ruleId, ruleOccurrence.date, input);
      } else if (editing && transactionId) {
        await updateTransaction(transactionId, input);
      } else {
        await createTransaction(input);
      }
      router.back();
    } catch (e) {
      if (e instanceof TransferCurrencyError) setError('transfer_currency');
      else {
        captureError(e);
        setError('generic');
      }
    }
  }

  async function handleDelete() {
    if (ruleOccurrence) {
      const scope = await chooseScope('delete');
      if (!scope) return;
      await deleteOccurrence(scope, ruleOccurrence.ruleId, ruleOccurrence.date);
    } else if (transactionId) {
      if (!(await confirmDestructive(t('tx.deleteTitle'), t('tx.deleteMessage')))) return;
      await deleteTransaction(transactionId);
    }
    router.back();
  }

  const accountItems = (accounts ?? []).map((a) => ({
    label: `${a.name} · ${a.currency}`,
    value: a.id,
    icon: a.icon,
    color: a.color,
  }));
  const destinationItems = accountItems.filter((i) => {
    const acc = accounts?.find((a) => a.id === i.value);
    return i.value !== accountId && acc?.currency === currency;
  });
  const categoryItems = (categories ?? []).map((c) => ({
    label: c.name,
    value: c.id,
    icon: c.icon,
    color: c.color,
  }));
  const typeColor =
    type === 'INCOME'
      ? theme.colors.income
      : type === 'EXPENSE'
        ? theme.colors.expense
        : theme.colors.transfer;

  const typeOptions = [
    { label: t('tx.expense'), value: 'EXPENSE' as const, color: theme.colors.expense },
    { label: t('tx.income'), value: 'INCOME' as const, color: theme.colors.income },
    ...(ruleOccurrence
      ? []
      : [{ label: t('tx.transfer'), value: 'TRANSFER' as const, color: theme.colors.transfer }]),
  ];

  const perInstallment = count >= 2 ? splitInstallments(amountMinor, count)[count - 1] : 0;

  return (
    <>
      <RouterStack.Screen
        options={{
          title: editing || occurrence ? t('tx.editTitle') : t('tx.newTitle'),
          headerRight: () => <HeaderSaveButton onPress={handleSave} />,
        }}
      />
      <FormBody>
        {ruleOccurrence ? <Txt $variant="caption">↻ {t('tx.recurringNotice')}</Txt> : null}
        <Segmented<TxType> options={typeOptions} value={type} onChange={changeType} />

        <MoneyInput
          testID="amount"
          label={t('tx.amount')}
          valueMinor={amountMinor}
          onChangeMinor={setAmountMinor}
          currency={currency}
          autoFocus={!editing && !occurrence}
          error={error === 'amount_required' ? t('errors.amount_required') : null}
        />

        {accounts && accounts.length === 0 ? (
          <Txt $variant="caption" $tone="warning">
            {t('tx.createFirstAccount')}
          </Txt>
        ) : null}

        <PickerField
          label={isTransfer ? t('tx.from') : t('tx.account')}
          items={accountItems}
          value={accountId}
          onSelect={changeAccount}
          placeholder={t('tx.selectAccount')}
        />

        {isTransfer ? (
          <PickerField
            label={t('tx.to')}
            items={destinationItems}
            value={transferAccountId}
            onSelect={setTransferAccountId}
            placeholder={t('tx.selectDestination')}
            hint={t('tx.sameCurrencyHint', { currency })}
            error={
              error && ['destination_required', 'same_account', 'transfer_currency'].includes(error)
                ? t(`errors.${error}`)
                : null
            }
          />
        ) : (
          <PickerField
            label={t('tx.category')}
            items={categoryItems}
            value={categoryId}
            onSelect={setCategoryId}
            placeholder={t('list.noCategory')}
          />
        )}

        <DateField label={t('tx.date')} value={date} onChange={changeDate} />

        <TextField
          label={t('tx.description')}
          value={description}
          onChangeText={setDescription}
          placeholder={t('tx.descriptionPlaceholder')}
          maxLength={200}
          testID="description"
        />

        {!isTransfer && !(canInstall && installments) ? (
          <SwitchField
            testID="projected"
            label={t('tx.projected')}
            hint={t('tx.projectedHint')}
            value={projected}
            tone="warning"
            onChange={(v) => {
              setProjected(v);
              setProjectedTouched(true);
            }}
          />
        ) : null}

        {canInstall ? (
          <SwitchField
            label={t('tx.installments')}
            hint={t('tx.installmentsHint')}
            value={installments}
            onChange={setInstallments}
          />
        ) : null}
        {canInstall && installments ? (
          <TextField
            label={t('tx.installmentsCount')}
            value={installmentsCount}
            onChangeText={setInstallmentsCount}
            keyboardType="number-pad"
            maxLength={3}
            hint={
              count >= 2
                ? t('tx.installmentsPreview', { count, amount: f.money(perInstallment, currency) })
                : undefined
            }
          />
        ) : null}

        {error &&
        !['amount_required', 'destination_required', 'same_account', 'transfer_currency'].includes(
          error,
        ) ? (
          <Txt $tone="expense" accessibilityLiveRegion="polite">
            {t(`errors.${error}`)}
          </Txt>
        ) : null}

        <PrimaryButton
          testID="save"
          title={editing || occurrence ? t('tx.saveChanges') : t('tx.add')}
          onPress={handleSave}
          color={typeColor}
        />

        {editing || occurrence ? (
          <DangerButton testID="delete" title={t('tx.delete')} onPress={handleDelete} />
        ) : null}
      </FormBody>
    </>
  );
}
