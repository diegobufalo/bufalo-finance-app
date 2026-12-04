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
  useCategoryMap,
  useProjectionInput,
  useUpcoming,
} from '@/db/queries';
import { flowsByCurrency, totalsByCurrency } from '@/domain/balance';
import type { CurrencyCode } from '@/domain/currency';
import { endOfMonthISO, todayISO } from '@/domain/dates';
import { initialPeriod, type Period, periodRange } from '@/domain/period';
import { projectedBalances, sumByCurrency } from '@/domain/projection';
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

  const [accountId, setAccountId] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>(() => initialPeriod(today));

  const scoped = useMemo(
    () => (accountId ? accounts.filter((a) => a.id === accountId) : accounts),
    [accounts, accountId],
  );
  const balances = useMemo(() => totalsByCurrency(scoped), [scoped]);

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

  const items = useMemo(
    () => upcoming.filter((u) => !accountId || u.accountId === accountId),
    [upcoming, accountId],
  );

  return (
    <>
      <ScrollScreen>
        <AccountChips accounts={accounts} value={accountId} onChange={setAccountId} />
        <MonthStepper period={period} onChange={setPeriod} allowAll />

        {balances.length === 0 ? (
          <EmptyState icon="wallet-outline" title={t('home.noAccounts')} />
        ) : null}

        {balances.map(({ currency, balanceMinor }) => {
          const fl = flows.get(currency) ?? { income: 0, expense: 0 };
          const result = fl.income - fl.expense;
          const proj = projected.get(currency) ?? balanceMinor;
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
            {items.map((item) => (
              <UpcomingRow
                key={item.id}
                item={item}
                today={today}
                category={item.categoryId ? categories.get(item.categoryId) : undefined}
              />
            ))}
          </Stack>
        ) : null}
      </ScrollScreen>
      <Fab onPress={() => router.push('/transaction/new')} />
    </>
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
