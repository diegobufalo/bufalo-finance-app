import { Stack as RouterStack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import { ShareBar } from '@/components/charts';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/form';
import {
  Badge,
  Card,
  Divider,
  Icon,
  ListRow,
  Row,
  ScrollScreen,
  SectionTitle,
  Txt,
} from '@/components/ui';
import { useAccount, useCardInvoices, useCardTransactions, useCategoryMap } from '@/db/queries';
import { todayISO } from '@/domain/dates';
import { currentInvoice, type Invoice, rowInvoiceMonth, toCardConfig } from '@/domain/invoice';
import { useFormat } from '@/i18n';

/** Mês mostrado ao abrir: a fatura fechada ainda não paga mais antiga ou, sem ela, a atual. */
function initialMonth(invoices: Invoice[], today: string): string | undefined {
  const unpaid = invoices.find((i) => i.status === 'closed' || i.status === 'overdue');
  return unpaid?.month ?? currentInvoice(invoices, today)?.month ?? invoices.at(-1)?.month;
}

export default function CardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const f = useFormat();
  const today = todayISO();
  const { data: accountRows } = useAccount(id);
  const card = accountRows?.[0];
  const summary = useCardInvoices().get(id);
  const { data: rows } = useCardTransactions(id);
  const categories = useCategoryMap();
  const [chosen, setChosen] = useState<string | null>(null);

  const invoices = summary?.invoices ?? [];
  const month = chosen ?? initialMonth(invoices, today);
  const index = invoices.findIndex((i) => i.month === month);
  const inv = invoices[index];
  const items =
    card && month
      ? (rows ?? []).filter((r) => rowInvoiceMonth(r, toCardConfig(card)) === month)
      : [];

  const header = (
    <RouterStack.Screen
      options={{
        title: card?.name ?? '',
        headerRight: () => (
          <Pressable
            onPress={() => router.push(`/account/${id}`)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('card.edit')}
            style={{ paddingHorizontal: 8 }}
          >
            <Icon name="create-outline" size={22} />
          </Pressable>
        ),
      }}
    />
  );
  if (!card || !inv) return header;

  const currency = card.currency;
  const limit = card.creditLimitMinor ?? 0;
  const debt = summary?.debtMinor ?? 0;
  const statusLabel =
    inv.paidMinor > 0 && inv.remainingMinor > 0 && inv.status !== 'open'
      ? t('invoice.partial')
      : t(`invoice.status.${inv.status}`);
  const statusTone =
    inv.status === 'overdue' ? 'expense' : inv.status === 'paid' ? 'income' : 'text';

  return (
    <ScrollScreen bottomInset={32}>
      {header}
      <Row $between>
        <Pressable
          disabled={index <= 0}
          onPress={() => setChosen(invoices[index - 1].month)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('invoice.previous')}
          style={{ opacity: index <= 0 ? 0.3 : 1 }}
        >
          <Icon name="chevron-back" />
        </Pressable>
        <Txt $variant="heading" accessibilityRole="header">
          {t('invoice.title', { month: f.monthYear(`${inv.month}-01`) })}
        </Txt>
        <Pressable
          disabled={index >= invoices.length - 1}
          onPress={() => setChosen(invoices[index + 1].month)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('invoice.next')}
          style={{ opacity: index >= invoices.length - 1 ? 0.3 : 1 }}
        >
          <Icon name="chevron-forward" />
        </Pressable>
      </Row>

      <Card>
        <Row $between>
          <Txt $variant="label">{t('invoice.total')}</Txt>
          <Badge $tone={statusTone} testID="invoice-status">
            {statusLabel}
          </Badge>
        </Row>
        <Txt $variant="amount" testID="invoice-total">
          {f.money(inv.totalMinor, currency)}
        </Txt>
        <Row $between>
          <Txt $variant="caption">{t('invoice.closesOn')}</Txt>
          <Txt>{f.date(inv.closingDate)}</Txt>
        </Row>
        <Row $between>
          <Txt $variant="caption">{t('invoice.dueOn')}</Txt>
          <Txt
            $bold={inv.status === 'overdue'}
            $tone={inv.status === 'overdue' ? 'expense' : 'text'}
          >
            {f.date(inv.dueDate)}
          </Txt>
        </Row>
        {inv.paidMinor > 0 ? (
          <Row $between>
            <Txt $variant="caption">{t('invoice.paid')}</Txt>
            <Txt $tone="income">{f.money(inv.paidMinor, currency)}</Txt>
          </Row>
        ) : null}
        {inv.paidMinor > 0 && inv.remainingMinor > 0 ? (
          <Row $between>
            <Txt $variant="caption">{t('invoice.remaining')}</Txt>
            <Txt $bold>{f.money(inv.remainingMinor, currency)}</Txt>
          </Row>
        ) : null}
        {inv.remainingMinor > 0 ? (
          <PrimaryButton
            testID="pay-invoice"
            title={t('invoice.pay')}
            onPress={() => router.push(`/invoice/pay?cardId=${id}&month=${inv.month}`)}
          />
        ) : null}
      </Card>

      {limit > 0 ? (
        <Card>
          <ShareBar
            label={t('card.availableLimit')}
            value={f.money(limit - debt, currency)}
            share={debt / limit}
            detail={t('card.limitOf', { limit: f.money(limit, currency) })}
          />
        </Card>
      ) : null}

      <SectionTitle>{t('invoice.items')}</SectionTitle>
      {items.length === 0 ? <EmptyState icon="receipt-outline" title={t('invoice.empty')} /> : null}
      {items.length > 0 ? (
        <Card style={{ paddingVertical: 4 }}>
          {items.map((r, i) => {
            const isPayment = r.type === 'TRANSFER' && r.transferAccountId === id;
            const isCredit = r.type === 'INCOME';
            const cat = r.categoryId ? categories.get(r.categoryId) : undefined;
            const base = isPayment
              ? t('invoice.payment')
              : r.description || cat?.name || t('list.noDescription');
            const title = r.installmentIndex
              ? `${base} (${r.installmentIndex}/${r.installmentCount})`
              : base;
            const sign = isPayment || isCredit ? '+' : '−';
            const sub = [f.date(r.occurredOn)]
              .concat(r.status === 'PROJECTED' ? [t('list.planned')] : [])
              .join(' · ');
            return (
              <Card key={r.id} style={{ padding: 0, borderWidth: 0 }}>
                {i > 0 ? <Divider /> : null}
                <ListRow
                  icon={isPayment ? 'checkmark-circle' : (cat?.icon ?? 'pricetag')}
                  iconColor={cat?.color}
                  title={title}
                  subtitle={sub}
                  onPress={() => router.push(`/transaction/${r.id}`)}
                  right={
                    <Txt $bold $tone={isPayment || isCredit ? 'income' : 'text'}>
                      {sign} {f.money(r.amountMinor, currency)}
                    </Txt>
                  }
                />
              </Card>
            );
          })}
        </Card>
      ) : null}
    </ScrollScreen>
  );
}
