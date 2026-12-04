import { router } from 'expo-router';
import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionList } from 'react-native';
import { styled } from 'styled-components/native';
import type { CurrencyCode } from '@/domain/currency';
import { initialPeriod, type Period, periodRange, groupByDay } from '@/domain/period';
import { todayISO } from '@/domain/dates';
import { useTransactionList } from '@/db/queries';
import { useFormat } from '@/i18n';
import { EmptyState } from './EmptyState';
import { useAppTheme } from './ThemeProvider';
import { MonthStepper, SearchField } from './filters';
import { Card, ListRow, Row, Stack, Txt } from './ui';

const Header = styled.View`
  padding: ${(p) => p.theme.spacing.lg}px ${(p) => p.theme.spacing.lg}px 0;
  gap: ${(p) => p.theme.spacing.md}px;
`;

const DayHeader = styled.View`
  padding: ${(p) => p.theme.spacing.md}px ${(p) => p.theme.spacing.lg}px
    ${(p) => p.theme.spacing.xs}px;
  background-color: ${(p) => p.theme.colors.background};
`;

const Item = styled.View`
  padding: 0 ${(p) => p.theme.spacing.lg}px;
`;

type ListItem = NonNullable<ReturnType<typeof useTransactionList>['data']>[number];
type Section = { date: string; title: string; data: ListItem[] };

/** Lançamentos de um tipo, por mês, agrupados por dia, com total do mês e busca. */
export function TransactionList({ type }: { type: 'INCOME' | 'EXPENSE' }) {
  const { t } = useTranslation();
  const f = useFormat();
  const theme = useAppTheme();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(todayISO()));
  const [search, setSearch] = useState('');
  const { from, to } = periodRange(period);
  // A consulta segue o texto com atraso, para não refazer a busca a cada tecla.
  const deferredSearch = useDeferredValue(search);
  const { data } = useTransactionList(type, from, to, deferredSearch);
  const isIncome = type === 'INCOME';

  const sections = useMemo<Section[]>(
    () =>
      groupByDay(data ?? []).map((g) => ({
        date: g.date,
        title: f.dayHeader(g.date),
        data: g.rows,
      })),
    [data, f],
  );

  const totals = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of data ?? []) map.set(r.currency, (map.get(r.currency) ?? 0) + r.amountMinor);
    return [...map.entries()];
  }, [data]);

  const renderItem = useCallback(
    ({ item }: { item: ListItem }) => <TransactionRow item={item} isIncome={isIncome} />,
    [isIncome],
  );

  const header = (
    <Header>
      <MonthStepper period={period} onChange={setPeriod} />
      <SearchField value={search} onChange={setSearch} />
      <Card>
        <Txt $variant="label" $upper>
          {t('list.monthTotal')}
        </Txt>
        {(totals.length ? totals : [['BRL', 0] as [string, number]]).map(([cur, total]) => (
          <Txt key={cur} $variant="heading" $tone={isIncome ? 'income' : 'expense'}>
            {f.money(total, cur as CurrencyCode)}
          </Txt>
        ))}
      </Card>
    </Header>
  );

  return (
    <SectionList<ListItem, Section>
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      sections={sections}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={header}
      stickySectionHeadersEnabled
      contentContainerStyle={{ paddingBottom: 96 }}
      initialNumToRender={20}
      windowSize={11}
      removeClippedSubviews
      ListEmptyComponent={
        <EmptyState
          icon={isIncome ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'}
          title={
            search
              ? t('list.emptySearch', { term: search })
              : t(isIncome ? 'list.emptyIncome' : 'list.emptyExpense')
          }
          subtitle={search ? undefined : t('list.emptyHint')}
        />
      }
      renderSectionHeader={({ section }) => (
        <DayHeader>
          <Txt $variant="label">{section.title}</Txt>
        </DayHeader>
      )}
      renderItem={renderItem}
    />
  );
}

const TransactionRow = memo(function TransactionRow({
  item,
  isIncome,
}: {
  item: ListItem;
  isIncome: boolean;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const amount = f.money(item.amountMinor, item.currency as CurrencyCode);
  const title = item.description || item.categoryName || t('list.noDescription');
  const sub = [item.categoryName ?? t('list.noCategory'), item.accountName]
    .concat(item.status === 'PROJECTED' ? [t('list.projected')] : [])
    .filter(Boolean)
    .join(' · ');
  return (
    <Item>
      <ListRow
        icon={item.categoryIcon ?? 'pricetag'}
        iconColor={item.categoryColor}
        title={title}
        subtitle={sub}
        accessibilityLabel={`${title}, ${sub}, ${amount}`}
        onPress={() => router.push(`/transaction/${item.id}`)}
        right={
          <Stack>
            <Txt $bold $tone={isIncome ? 'income' : 'expense'}>
              {isIncome ? '+' : '−'} {amount}
            </Txt>
            {item.recurrenceId ? (
              <Row $gap={4} style={{ justifyContent: 'flex-end' }}>
                <Txt $variant="caption">↻</Txt>
              </Row>
            ) : null}
          </Stack>
        }
      />
    </Item>
  );
});
