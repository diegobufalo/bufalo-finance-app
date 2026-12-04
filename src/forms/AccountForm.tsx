import { Stack as RouterStack, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { confirmDestructive } from '@/components/dialogs';
import {
  ColorPicker,
  DangerButton,
  FormBody,
  HeaderSaveButton,
  IconPicker,
  MoneyInput,
  PickerField,
  PrimaryButton,
  SecondaryButton,
  Segmented,
  TextField,
} from '@/components/form';
import {
  createAccount,
  setAccountArchived,
  updateAccount,
  type AccountInput,
} from '@/db/mutations';
import { useAccount, useAccounts, useSettings } from '@/db/queries';
import { CURRENCY_CODES, CURRENCY_SYMBOLS, type CurrencyCode } from '@/domain/currency';
import { accountSchema, firstError } from '@/domain/schemas';
import { PRESET_COLORS } from '@/theme';
import { Txt } from '@/components/ui';

import { ACCOUNT_TYPES, type AccountType, isAvailable } from '@/domain/balance';

type AccType = AccountType;

function parseDay(v: string): number | null {
  const n = Number.parseInt(v, 10);
  return Number.isNaN(n) ? null : Math.min(31, Math.max(1, n));
}

export function AccountForm({ accountId }: { accountId?: string }) {
  const { t } = useTranslation();
  const editing = !!accountId;
  const { data: existing } = useAccount(accountId);
  const settings = useSettings();

  const [name, setName] = useState('');
  const [type, setType] = useState<AccType>('WALLET');
  const [currency, setCurrency] = useState<CurrencyCode>('BRL');
  const [openingBalanceMinor, setOpeningBalanceMinor] = useState(0);
  const [color, setColor] = useState<string>(PRESET_COLORS[5]);
  const [icon, setIcon] = useState<string>('wallet');
  const [creditLimitMinor, setCreditLimitMinor] = useState(0);
  const [closingDay, setClosingDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState<string | null>(null);
  const { data: allAccounts } = useAccounts();
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const row = existing?.[0];
  // Preenche os campos uma vez, quando os dados chegam (atualização durante o render).
  if (!loaded) hydrate();
  function hydrate() {
    if (!editing) {
      if (!settings) return;
      setCurrency(settings.currency as CurrencyCode);
      setLoaded(true);
      return;
    }
    if (!row) return;
    setName(row.name);
    setType(row.type);
    setCurrency(row.currency as CurrencyCode);
    // No cartão, o saldo inicial é a fatura em aberto: gravado negativo, mostrado positivo.
    setOpeningBalanceMinor(
      row.type === 'BANK_CREDIT' ? -row.openingBalanceMinor : row.openingBalanceMinor,
    );
    setPaymentAccountId(row.paymentAccountId ?? null);
    setColor(row.color ?? PRESET_COLORS[5]);
    setIcon(row.icon ?? 'wallet');
    setCreditLimitMinor(row.creditLimitMinor ?? 0);
    setClosingDay(row.closingDay ? String(row.closingDay) : '');
    setDueDay(row.dueDay ? String(row.dueDay) : '');
    setLoaded(true);
  }

  const isCredit = type === 'BANK_CREDIT';
  const input: AccountInput = {
    name: name.trim(),
    type,
    currency,
    color,
    icon,
    openingBalanceMinor: isCredit ? -openingBalanceMinor : openingBalanceMinor,
    creditLimitMinor: isCredit ? creditLimitMinor : null,
    closingDay: isCredit ? parseDay(closingDay) : null,
    dueDay: isCredit ? parseDay(dueDay) : null,
    paymentAccountId: isCredit ? paymentAccountId : null,
  };
  const payers = (allAccounts ?? []).filter(
    (a) => a.currency === currency && isAvailable(a) && a.id !== accountId,
  );

  async function handleSave() {
    const err = firstError(accountSchema.safeParse(input));
    if (err) return setError(err);
    if (editing && accountId) await updateAccount(accountId, input);
    else await createAccount(input);
    router.back();
  }

  async function toggleArchive() {
    if (!accountId || !row) return;
    if (
      !row.archived &&
      !(await confirmDestructive(
        t('account.archiveTitle'),
        t('account.archiveMessage'),
        t('account.archive'),
      ))
    ) {
      return;
    }
    await setAccountArchived(accountId, !row.archived);
    router.back();
  }

  return (
    <>
      <RouterStack.Screen
        options={{
          title: editing ? t('account.editTitle') : t('account.newTitle'),
          headerRight: () => <HeaderSaveButton onPress={handleSave} />,
        }}
      />
      <FormBody>
        <TextField
          label={t('account.name')}
          value={name}
          onChangeText={setName}
          placeholder={t('account.namePlaceholder')}
          maxLength={60}
          error={error && error !== 'card_days_required' ? t(`errors.${error}`) : null}
          testID="account-name"
        />
        <Segmented<AccType>
          label={t('account.type')}
          options={ACCOUNT_TYPES.map((v) => ({
            label: t(`account.types.${v}`),
            value: v,
          }))}
          value={type}
          onChange={setType}
        />
        {type === 'INVESTMENT' ? <Txt $variant="caption">{t('account.investmentHint')}</Txt> : null}
        <PickerField
          label={t('account.currency')}
          items={CURRENCY_CODES.map((c) => ({ label: `${CURRENCY_SYMBOLS[c]} · ${c}`, value: c }))}
          value={currency}
          onSelect={(v) => setCurrency(v as CurrencyCode)}
        />
        <MoneyInput
          label={isCredit ? t('account.openingInvoice') : t('account.openingBalance')}
          valueMinor={openingBalanceMinor}
          onChangeMinor={setOpeningBalanceMinor}
          currency={currency}
        />
        {isCredit ? (
          <>
            <MoneyInput
              label={t('account.creditLimit')}
              valueMinor={creditLimitMinor}
              onChangeMinor={setCreditLimitMinor}
              currency={currency}
            />
            <TextField
              label={t('account.closingDay')}
              value={closingDay}
              onChangeText={setClosingDay}
              keyboardType="number-pad"
              placeholder={t('account.dayPlaceholder')}
              maxLength={2}
            />
            <TextField
              label={t('account.dueDay')}
              value={dueDay}
              onChangeText={setDueDay}
              keyboardType="number-pad"
              placeholder={t('account.dayPlaceholder')}
              maxLength={2}
              error={error === 'card_days_required' ? t('errors.card_days_required') : null}
            />
            <PickerField
              label={t('account.paymentAccount')}
              hint={t('account.paymentAccountHint')}
              items={payers.map((a) => ({
                label: a.name,
                value: a.id,
                icon: a.icon,
                color: a.color,
              }))}
              value={paymentAccountId}
              onSelect={setPaymentAccountId}
              placeholder={t('account.noPaymentAccount')}
            />
          </>
        ) : null}
        <ColorPicker label={t('account.color')} value={color} onChange={setColor} />
        <IconPicker label={t('account.icon')} value={icon} color={color} onChange={setIcon} />
        <PrimaryButton
          title={editing ? t('tx.saveChanges') : t('account.create')}
          onPress={handleSave}
          color={color}
        />
        {editing && row ? (
          row.archived ? (
            <SecondaryButton
              title={t('account.unarchive')}
              icon="archive-outline"
              onPress={toggleArchive}
            />
          ) : (
            <DangerButton title={t('account.archive')} onPress={toggleArchive} />
          )
        ) : null}
      </FormBody>
    </>
  );
}
