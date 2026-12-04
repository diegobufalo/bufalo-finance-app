import { Stack as RouterStack, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DateField,
  FormBody,
  HeaderSaveButton,
  MoneyInput,
  PickerField,
  PrimaryButton,
} from '@/components/form';
import { Txt } from '@/components/ui';
import { payInvoice } from '@/db/mutations';
import { useAccounts, useCardInvoices } from '@/db/queries';
import { isAvailable } from '@/domain/balance';
import { type ISODate, todayISO } from '@/domain/dates';
import { paymentAccountFor } from '@/domain/invoice';
import { useFormat } from '@/i18n';
import { captureError } from '@/lib/sentry';

/** Pagar uma fatura, toda ou em parte, escolhendo a conta e a data. */
export function InvoicePaymentForm({ cardId, month }: { cardId: string; month: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { data: accounts } = useAccounts();
  const invoice = useCardInvoices()
    .get(cardId)
    ?.invoices.find((i) => i.month === month);
  const card = accounts?.find((a) => a.id === cardId);

  const [amountMinor, setAmountMinor] = useState<number | null>(null);
  const [fromId, setFromId] = useState<string | null>(null);
  const [date, setDate] = useState<ISODate>(todayISO());
  const [error, setError] = useState<string | null>(null);

  const payers = (accounts ?? []).filter((a) => a.currency === card?.currency && isAvailable(a));
  const suggested = card ? paymentAccountFor(card, payers) : undefined;
  const from = fromId ?? suggested?.id ?? null;
  const remaining = Math.max(0, invoice?.remainingMinor ?? 0);
  const amount = amountMinor ?? remaining;
  const monthName = f.monthYear(`${month}-01`);

  async function handleSave() {
    if (!card || !from) return setError('account_required');
    if (amount <= 0) return setError('amount_required');
    try {
      await payInvoice({
        cardId,
        month,
        fromAccountId: from,
        amountMinor: amount,
        occurredOn: date,
        description: t('invoice.paymentDescription', { card: card.name, month: monthName }),
      });
      router.back();
    } catch (e) {
      captureError(e);
      setError('generic');
    }
  }

  return (
    <>
      <RouterStack.Screen
        options={{
          title: t('invoice.payTitle'),
          headerRight: () => <HeaderSaveButton onPress={handleSave} />,
        }}
      />
      <FormBody>
        {card ? (
          <Txt $variant="caption">
            {t('invoice.payHint', {
              card: card.name,
              month: monthName,
              amount: f.money(remaining, card.currency),
            })}
          </Txt>
        ) : null}
        <MoneyInput
          testID="payment-amount"
          label={t('tx.amount')}
          valueMinor={amount}
          onChangeMinor={setAmountMinor}
          currency={card?.currency ?? 'BRL'}
          error={error === 'amount_required' ? t('errors.amount_required') : null}
        />
        {card && amount > 0 && amount < remaining ? (
          <Txt $variant="caption">
            {t('invoice.partialHint', { amount: f.money(remaining - amount, card.currency) })}
          </Txt>
        ) : null}
        <PickerField
          label={t('invoice.payFrom')}
          items={payers.map((a) => ({
            label: a.name,
            value: a.id,
            icon: a.icon,
            color: a.color,
          }))}
          value={from}
          onSelect={setFromId}
          placeholder={t('tx.selectAccount')}
          error={error === 'account_required' ? t('errors.account_required') : null}
        />
        <DateField label={t('tx.date')} value={date} onChange={setDate} />
        {error === 'generic' ? <Txt $tone="expense">{t('errors.generic')}</Txt> : null}
        <PrimaryButton testID="save-payment" title={t('invoice.pay')} onPress={handleSave} />
      </FormBody>
    </>
  );
}
