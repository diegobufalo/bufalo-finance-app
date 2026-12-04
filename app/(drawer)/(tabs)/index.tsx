import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { AccountChips, MonthStepper } from '@/components/filters';
import {
  Card,
  Divider,
  Icon,
  IconCircle,
  Row,
  ScrollScreen,
  SectionTitle,
  SmallButton,
  Stack,
  Txt,
} from '@/components/ui';
import { confirmOccurrence, confirmTransaction } from '@/db/mutations';
import {
  type UpcomingItem,
  useAccountsWithBalance,
  useCardInvoices,
  useCategoryMap,
  useProjectionInput,
  useUpcoming,
} from '@/db/queries';
import {
  flowsByCurrency,
  isAvailable,
  isCreditCard,
  isInvestment,
  totalsByCurrency,
} from '@/domain/balance';
import type { Invoice } from '@/domain/invoice';
import type { CurrencyCode } from '@/domain/currency';
import { addDaysISO, endOfMonthISO, todayISO } from '@/domain/dates';
import { initialPeriod, type Period, periodRange } from '@/domain/period';
import {
  dailyProjection,
  firstNegative,
  projectedBalances,
  sumByCurrency,
} from '@/domain/projection';
import { SpendableToday } from '@/components/SpendableToday';
import { useFormat } from '@/i18n';

export default function HomeScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const today = todayISO();
  const monthEnd = endOfMonthISO(today);

  const accounts = useAccountsWithBalance();
  const projection = useProjectionInput();
  const upcoming = useUpcoming(monthEnd);
  const categories = useCategoryMap();
  const cards = useCardInvoices();

  const [accountId, setAccountId] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>(() => initialPeriod(today));

  // Sem conta escolhida, o saldo é só o dinheiro disponível; corretoras e cartões aparecem
  // à parte.
  const scoped = useMemo(
    () => (accountId ? accounts.filter((a) => a.id === accountId) : accounts.filter(isAvailable)),
    [accounts, accountId],
  );
  const cardDebt = useMemo(() => {
    const map = new Map<string, number>();
    if (accountId) return map;
    for (const a of accounts.filter(isCreditCard)) {
      const debt = cards.get(a.id)?.debtMinor ?? 0;
      map.set(a.currency, (map.get(a.currency) ?? 0) + debt);
    }
    return map;
  }, [accounts, accountId, cards]);
  const invested = useMemo(
    () =>
      new Map(
        totalsByCurrency(accountId ? [] : accounts.filter(isInvestment)).map((b) => [
          b.currency,
          b.balanceMinor,
        ]),
      ),
    [accounts, accountId],
  );
  const balances = useMemo(() => {
    const list = totalsByCurrency(scoped);
    for (const currency of [...invested.keys(), ...cardDebt.keys()])
      if (!list.some((b) => b.currency === currency))
        list.push({ currency: currency as CurrencyCode, balanceMinor: 0 });
    return list;
  }, [scoped, invested, cardDebt]);

  const projected = useMemo(
    () => sumByCurrency(projectedBalances(projection, monthEnd), scoped),
    [projection, monthEnd, scoped],
  );

  const flows = useMemo(() => {
    const { from, to } = periodRange(period);
    const rows = projection.ledger.filter(
      (r) => r.status === 'CONFIRMED' && (!accountId || r.accountId === accountId),
    );
    return flowsByCurrency(rows, from, to);
  }, [projection.ledger, period, accountId]);

  // Faturas com valor em aberto que vencem até o fim do mês entram nos próximos vencimentos.
  // Primeira conta que fica negativa nos próximos 30 dias (ex.: no dia de pagar a fatura).
  const negative = useMemo(() => {
    const ids = accounts.filter(isAvailable).map((a) => a.id);
    return firstNegative(dailyProjection(projection, addDaysISO(today, 30)), ids);
  }, [projection, accounts, today]);
  const negativeAccount = negative ? accounts.find((a) => a.id === negative.accountId) : undefined;

  const items = useMemo(() => {
    const list: HomeItem[] = upcoming
      .filter((u) => !accountId || u.accountId === accountId)
      .map((u) => ({ kind: 'tx', date: u.occurredOn, item: u }));
    for (const card of accounts.filter(isCreditCard)) {
      if (accountId && accountId !== card.id) continue;
      for (const inv of cards.get(card.id)?.invoices ?? []) {
        if (inv.remainingMinor > 0 && inv.dueDate <= monthEnd)
          list.push({ kind: 'invoice', date: inv.dueDate, card, invoice: inv });
      }
    }
    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [upcoming, accounts, cards, accountId, monthEnd]);

  return (
    <>
      <ScrollScreen>
        <AccountChips accounts={accounts} value={accountId} onChange={setAccountId} />
        {negative && negativeAccount ? (
          <Card $row style={{ gap: 12 }} testID="negative-alert">
            <Icon name="warning" tone="expense" />
            <Txt $flex $tone="expense">
              {t('home.negativeAlert', {
                account: negativeAccount.name,
                date: f.date(negative.date),
                amount: f.money(negative.balanceMinor, negativeAccount.currency),
              })}
            </Txt>
          </Card>
        ) : null}
        {!accountId && balances.length > 0 ? (
          <SpendableToday currency={balances[0].currency} />
        ) : null}
        <MonthStepper period={period} onChange={setPeriod} allowAll />

        {balances.length === 0 ? (
          <EmptyState icon="wallet-outline" title={t('home.noAccounts')} />
        ) : null}

        {balances.map(({ currency, balanceMinor }) => {
          const fl = flows.get(currency) ?? { income: 0, expense: 0 };
          const result = fl.income - fl.expense;
          const proj = projected.get(currency) ?? balanceMinor;
          const inv = invested.get(currency);
          const debt = cardDebt.get(currency);
          return (
            <Card key={currency} testID={`balance-${currency}`}>
              <Txt $variant="label">{t('home.currentBalance', { currency })}</Txt>
              <Txt
                $variant="amount"
                $tone={balanceMinor >= 0 ? 'income' : 'expense'}
                testID="current-balance"
              >
                {f.money(balanceMinor, currency)}
              </Txt>
              <Row $between>
                <Txt $variant="caption">{t('home.projectedEndOfMonth')}</Txt>
                <Txt $bold $tone={proj >= 0 ? 'text' : 'expense'} testID="projected-balance">
                  {f.money(proj, currency)}
                </Txt>
              </Row>
              {inv !== undefined ? (
                <Row $between>
                  <Txt $variant="caption">{t('home.invested')}</Txt>
                  <Txt $bold $tone={inv >= 0 ? 'text' : 'expense'} testID="invested-balance">
                    {f.money(inv, currency)}
                  </Txt>
                </Row>
              ) : null}
              {debt !== undefined ? (
                <Row $between>
                  <Txt $variant="caption">{t('home.cardDebt')}</Txt>
                  <Txt $bold $tone={debt > 0 ? 'expense' : 'text'} testID="card-debt">
                    {f.money(debt, currency)}
                  </Txt>
                </Row>
              ) : null}
              <Divider />
              <Row $between style={{ marginTop: 4 }}>
                <Summary
                  label={t('home.income')}
                  value={f.money(fl.income, currency)}
                  tone="income"
                  icon="arrow-down-circle"
                />
                <Summary
                  label={t('home.expenses')}
                  value={f.money(fl.expense, currency)}
                  tone="expense"
                  icon="arrow-up-circle"
                />
              </Row>
              <Row $between>
                <Txt $variant="caption">{t('home.periodResult')}</Txt>
                <Txt $bold $tone={result >= 0 ? 'income' : 'expense'}>
                  {f.signed(result, currency as CurrencyCode)}
                </Txt>
              </Row>
            </Card>
          );
        })}

        {items.length > 0 ? (
          <Stack $gap={8}>
            <SectionTitle>{t('home.upcoming')}</SectionTitle>
            {items.map((it) =>
              it.kind === 'invoice' ? (
                <InvoiceRow
                  key={`${it.card.id}-${it.invoice.month}`}
                  card={it.card}
                  invoice={it.invoice}
                  today={today}
                />
              ) : (
                <UpcomingRow
                  key={it.item.id}
                  item={it.item}
                  today={today}
                  category={it.item.categoryId ? categories.get(it.item.categoryId) : undefined}
                />
              ),
            )}
          </Stack>
        ) : null}
      </ScrollScreen>
      <Fab onPress={() => router.push('/transaction/new')} />
    </>
  );
}

type CardRef = {
  id: string;
  name: string;
  currency: string;
  icon: string | null;
  color: string | null;
};

type HomeItem =
  | { kind: 'tx'; date: string; item: UpcomingItem }
  | { kind: 'invoice'; date: string; card: CardRef; invoice: Invoice };

function InvoiceRow({ card, invoice, today }: { card: CardRef; invoice: Invoice; today: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  const overdue = invoice.dueDate < today;
  const title = t('home.invoiceOf', { card: card.name });
  const due = t(overdue ? 'home.overdueOn' : 'home.dueOn', { date: f.date(invoice.dueDate) });
  const amount = f.money(invoice.remainingMinor, card.currency);
  const actionLabel = t('home.pay');
  return (
    <Card $row style={{ gap: 12 }}>
      <IconCircle name={card.icon ?? 'card'} color={card.color} />
      <Stack $flex>
        <Txt
          $bold
          numberOfLines={1}
          onPress={() => router.push(`/card/${card.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`${title}, ${due}, ${amount}`}
        >
          {title}
        </Txt>
        <Txt $variant="caption" $tone={overdue ? 'expense' : 'textSecondary'} $bold={overdue}>
          {due}
          {invoice.status === 'open' ? ` · ${t('invoice.status.open').toLowerCase()}` : ''}
        </Txt>
      </Stack>
      <Stack $gap={4} style={{ alignItems: 'flex-end' }}>
        <Txt $bold>{amount}</Txt>
        <SmallButton
          icon="checkmark"
          title={actionLabel}
          onPress={() => router.push(`/invoice/pay?cardId=${card.id}&month=${invoice.month}`)}
          accessibilityLabel={`${actionLabel}: ${title}`}
          testID={`pay-invoice-${card.id}-${invoice.month}`}
        />
      </Stack>
    </Card>
  );
}

function Summary({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: string;
  tone: 'income' | 'expense';
  icon: 'arrow-down-circle' | 'arrow-up-circle';
}) {
  return (
    <Row style={{ flex: 1 }} accessible accessibilityLabel={`${label}: ${value}`}>
      <Icon name={icon} size={18} tone={tone} />
      <Stack>
        <Txt $variant="caption">{label}</Txt>
        <Txt $bold $tone={tone}>
          {value}
        </Txt>
      </Stack>
    </Row>
  );
}

function UpcomingRow({
  item,
  today,
  category,
}: {
  item: UpcomingItem;
  today: string;
  category?: { name: string; icon: string | null; color: string | null };
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const overdue = item.occurredOn < today;
  const isIncome = item.type === 'INCOME';
  const title = item.description || category?.name || t('home.projectedItem');
  const due = t(overdue ? 'home.overdueOn' : 'home.dueOn', { date: f.date(item.occurredOn) });
  const amount = f.money(item.amountMinor, item.currency);
  const actionLabel = t(isIncome ? 'home.received' : 'home.pay');

  const open = () =>
    item.stored
      ? router.push(`/transaction/${item.id}`)
      : router.push(`/transaction/occurrence?ruleId=${item.ruleId}&date=${item.occurrenceDate}`);

  const confirm = () =>
    item.stored
      ? confirmTransaction(item.id)
      : confirmOccurrence(item.ruleId!, item.occurrenceDate!);

  return (
    <Card $row style={{ gap: 12 }}>
      <IconCircle
        name={category?.icon ?? (isIncome ? 'cash' : 'receipt')}
        color={category?.color}
      />
      <Stack $flex>
        <Txt
          $bold
          numberOfLines={1}
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={`${title}, ${due}, ${amount}`}
        >
          {title}
        </Txt>
        <Txt $variant="caption" $tone={overdue ? 'expense' : 'textSecondary'} $bold={overdue}>
          {due}
          {item.ruleId ? ` · ${t('home.recurring')}` : ''}
        </Txt>
      </Stack>
      <Stack $gap={4} style={{ alignItems: 'flex-end' }}>
        <Txt $bold $tone={isIncome ? 'income' : 'text'}>
          {amount}
        </Txt>
        <SmallButton
          icon="checkmark"
          title={actionLabel}
          onPress={confirm}
          accessibilityLabel={`${actionLabel}: ${title}`}
          testID={`confirm-${item.id}`}
        />
      </Stack>
    </Card>
  );
}
