import { router } from 'expo-router';
import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, SectionList } from 'react-native';
import { styled } from 'styled-components/native';
import {
  confirmOccurrence,
  confirmTransaction,
  deleteInstallments,
  deleteOccurrence,
  deleteTransaction,
  unconfirmTransaction,
} from '@/db/mutations';
import { useAccounts, useCategoryMap, useEntries } from '@/db/queries';
import type { CurrencyCode } from '@/domain/currency';
import { todayISO } from '@/domain/dates';
import {
  type Breakdown,
  breakdown,
  emptyFilter,
  type Entry,
  type EntryFilter,
  entryState,
  focusCategory,
  matchesFilter,
  NO_CATEGORY,
  normalizeSearch,
  sortEntries,
  type StatusFilter,
} from '@/domain/entries';
import { groupByDay, initialPeriod, type Period, periodRange } from '@/domain/period';
import { useFormat } from '@/i18n';
import { ActionSheet, type SheetAction } from './ActionSheet';
import { ShareBar } from './charts';
import { chooseScope, confirmDestructive } from './dialogs';
import { EmptyState } from './EmptyState';
import { MonthStepper, SearchField } from './filters';
import { Segmented } from './form';
import { useAppTheme } from './ThemeProvider';
import { Card, Icon, IconCircle, Row, SmallButton, Stack, Txt } from './ui';

const Header = styled.View`
  padding: ${(p) => p.theme.spacing.lg}px ${(p) => p.theme.spacing.lg}px 0;
  gap: ${(p) => p.theme.spacing.md}px;
`;

const DayHeader = styled.View`
  flex-direction: row;
  justify-content: space-between;
  padding: ${(p) => p.theme.spacing.md}px ${(p) => p.theme.spacing.lg}px
    ${(p) => p.theme.spacing.xs}px;
  background-color: ${(p) => p.theme.colors.background};
`;

const RowWrap = styled.View`
  flex-direction: row;
  align-items: center;
  gap: ${(p) => p.theme.spacing.sm}px;
  padding: ${(p) => p.theme.spacing.sm}px ${(p) => p.theme.spacing.lg}px;
`;

const RowMain = styled.Pressable`
  flex: 1;
  flex-direction: row;
  align-items: center;
  gap: ${(p) => p.theme.spacing.md}px;
`;

const FilterTag = styled.Pressable`
  flex-direction: row;
  align-items: center;
  gap: 4px;
  padding: 4px ${(p) => p.theme.spacing.sm}px;
  border-radius: ${(p) => p.theme.radius.pill}px;
  background-color: ${(p) => p.theme.colors.surface};
`;

const SHARES_COLLAPSED = 5;

type Names = {
  category: (id: string | null) => { name: string; icon: string | null; color: string | null };
  /** Categoria do lançamento; um dividido mostra as categorias das partes. */
  entryCategory: (e: Entry) => { name: string; icon: string | null; color: string | null };
  account: (id: string) => string;
};

/**
 * Entradas ou saídas de um período: realizadas, previstas e as próximas ocorrências das
 * recorrências, com totais, divisão por categoria e por conta, filtros e ações por item.
 */
export function TransactionList({ type }: { type: 'INCOME' | 'EXPENSE' }) {
  const { t } = useTranslation();
  const f = useFormat();
  const theme = useAppTheme();
  const today = todayISO();
  const isIncome = type === 'INCOME';

  const [period, setPeriod] = useState<Period>(() => initialPeriod(today));
  const [filter, setFilter] = useState<EntryFilter>(emptyFilter);
  const [search, setSearch] = useState('');
  const [showDetails, setShowDetails] = useState(true);
  const [allCategories, setAllCategories] = useState(false);
  const [selected, setSelected] = useState<Entry | null>(null);
  // A filtragem segue o texto com atraso, para não refazer a lista a cada tecla.
  const deferredSearch = useDeferredValue(search);

  const { from, to } = periodRange(period);
  const entries = useEntries(type, from, to);
  const categoryMap = useCategoryMap();
  const { data: accounts } = useAccounts(true);

  const names = useMemo<Names>(() => {
    const accs = new Map((accounts ?? []).map((a) => [a.id, a.name]));
    const category: Names['category'] = (id) => {
      const c = id ? categoryMap.get(id) : undefined;
      return c
        ? { name: c.name, icon: c.icon, color: c.color }
        : { name: t('list.noCategory'), icon: null, color: null };
    };
    return {
      category,
      entryCategory: (e) =>
        e.splits?.length
          ? {
              name: t('list.split', {
                names: e.splits.map((p) => category(p.categoryId).name).join(', '),
              }),
              icon: 'pie-chart',
              color: null,
            }
          : category(e.categoryId),
      account: (id) => accs.get(id) ?? t('list.unknownAccount'),
    };
  }, [accounts, categoryMap, t]);

  const searched = useMemo(() => {
    const term = normalizeSearch(deferredSearch);
    if (!term) return entries;
    return entries.filter((e) =>
      normalizeSearch(
        [e.description, names.entryCategory(e).name, names.account(e.accountId), e.label]
          .filter(Boolean)
          .join(' '),
      ).includes(term),
    );
  }, [entries, deferredSearch, names]);

  const visible = useMemo(
    () =>
      sortEntries(
        searched
          .filter((e) => matchesFilter(e, filter, today))
          .map((e) => focusCategory(e, filter.categoryId)),
        filter.status,
      ),
    [searched, filter, today],
  );
  const summary = useMemo(() => breakdown(visible, today), [visible, today]);
  // As divisões ignoram o próprio filtro, para dar para trocar de categoria ou conta direto.
  const byCategory = useMemo(
    () =>
      breakdown(
        searched.filter((e) => matchesFilter(e, { ...filter, categoryId: null }, today)),
        today,
      ),
    [searched, filter, today],
  );
  const byAccount = useMemo(
    () =>
      breakdown(
        searched.filter((e) => matchesFilter(e, { ...filter, accountId: null }, today)),
        today,
      ),
    [searched, filter, today],
  );

  const sections = useMemo(
    () =>
      groupByDay(visible).map((g) => {
        const currencies = new Set(g.rows.map((r) => r.currency));
        const total =
          currencies.size === 1
            ? f.money(
                g.rows.reduce((s, r) => s + r.amountMinor, 0),
                g.rows[0].currency as CurrencyCode,
              )
            : null;
        return { date: g.date, title: f.dayHeader(g.date), total, data: g.rows };
      }),
    [visible, f],
  );

  const openEntry = useCallback((e: Entry) => {
    if (e.stored) router.push(`/transaction/${e.id}`);
    else router.push(`/transaction/occurrence?ruleId=${e.ruleId}&date=${e.occurredOn}`);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: Entry }) => (
      <EntryRow entry={item} today={today} names={names} onPress={openEntry} onMore={setSelected} />
    ),
    [today, names, openEntry],
  );

  const toggleCategory = (key: string) =>
    setFilter((cur) => ({ ...cur, categoryId: cur.categoryId === key ? null : key }));
  const toggleAccount = (key: string) =>
    setFilter((cur) => ({ ...cur, accountId: cur.accountId === key ? null : key }));

  const filtersOn = filter.categoryId !== null || filter.accountId !== null;

  const header = (
    <Header>
      <MonthStepper period={period} onChange={setPeriod} />
      <Segmented<StatusFilter>
        options={[
          { label: t('list.filterAll'), value: 'all' },
          { label: t('list.filterDone'), value: 'done' },
          { label: t('list.filterPlanned'), value: 'planned', color: theme.colors.warning },
        ]}
        value={filter.status}
        onChange={(status) => setFilter((cur) => ({ ...cur, status }))}
      />

      {filtersOn ? (
        <Row $gap={8} style={{ flexWrap: 'wrap' }}>
          {filter.categoryId !== null ? (
            <ActiveFilter
              label={
                filter.categoryId === NO_CATEGORY
                  ? t('list.noCategory')
                  : names.category(filter.categoryId).name
              }
              onClear={() => setFilter((cur) => ({ ...cur, categoryId: null }))}
            />
          ) : null}
          {filter.accountId !== null ? (
            <ActiveFilter
              label={names.account(filter.accountId)}
              onClear={() => setFilter((cur) => ({ ...cur, accountId: null }))}
            />
          ) : null}
        </Row>
      ) : null}

      {(summary.length ? summary : [null]).map((b, i) => (
        <SummaryCard
          key={b?.currency ?? i}
          b={b}
          isIncome={isIncome}
          onOverdue={() => setFilter((cur) => ({ ...cur, status: 'planned' }))}
        />
      ))}

      {byCategory.some((b) => b.count > 0) ? (
        <Pressable
          onPress={() => setShowDetails((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showDetails }}
        >
          <Row $between>
            <Txt $variant="label" $upper>
              {t('list.details')}
            </Txt>
            <Icon name={showDetails ? 'chevron-up' : 'chevron-down'} tone="textSecondary" />
          </Row>
        </Pressable>
      ) : null}

      {showDetails
        ? byCategory.map((b) => {
            const shown = allCategories ? b.byCategory : b.byCategory.slice(0, SHARES_COLLAPSED);
            return (
              <Card key={`cat-${b.currency}`} style={{ gap: 8 }}>
                <Txt $variant="label" $upper>
                  {byCategory.length > 1
                    ? `${t('list.byCategory')} · ${b.currency}`
                    : t('list.byCategory')}
                </Txt>
                {shown.map((s) => {
                  const cat =
                    s.key === NO_CATEGORY
                      ? { name: t('list.noCategory'), color: null }
                      : names.category(s.key);
                  return (
                    <ShareBar
                      key={s.key}
                      label={cat.name}
                      color={cat.color}
                      value={f.money(s.totalMinor, b.currency)}
                      share={s.share}
                      detail={`${t('list.count', { count: s.count })} · ${Math.round(s.share * 100)}%`}
                      active={filter.categoryId === s.key}
                      onPress={() => toggleCategory(s.key)}
                    />
                  );
                })}
                {b.byCategory.length > SHARES_COLLAPSED ? (
                  <Pressable onPress={() => setAllCategories((v) => !v)} accessibilityRole="button">
                    <Txt $tone="primary" $bold>
                      {allCategories
                        ? t('list.showLess')
                        : t('list.showAll', { count: b.byCategory.length })}
                    </Txt>
                  </Pressable>
                ) : null}
              </Card>
            );
          })
        : null}

      {showDetails
        ? byAccount
            .filter((b) => b.byAccount.length > 1 || filter.accountId !== null)
            .map((b) => (
              <Card key={`acc-${b.currency}`} style={{ gap: 8 }}>
                <Txt $variant="label" $upper>
                  {byAccount.length > 1
                    ? `${t('list.byAccount')} · ${b.currency}`
                    : t('list.byAccount')}
                </Txt>
                {b.byAccount.map((s) => (
                  <ShareBar
                    key={s.key}
                    label={names.account(s.key)}
                    color={accounts?.find((a) => a.id === s.key)?.color}
                    value={f.money(s.totalMinor, b.currency)}
                    share={s.share}
                    detail={t('list.count', { count: s.count })}
                    active={filter.accountId === s.key}
                    onPress={() => toggleAccount(s.key)}
                  />
                ))}
              </Card>
            ))
        : null}

      <SearchField value={search} onChange={setSearch} />
    </Header>
  );

  const actions = selected ? entryActions(selected, today, isIncome, t) : [];

  return (
    <>
      <SectionList<Entry, (typeof sections)[number]>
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
                : filtersOn || filter.status !== 'all'
                  ? t('list.emptyFiltered')
                  : t(isIncome ? 'list.emptyIncome' : 'list.emptyExpense')
            }
            subtitle={search || filtersOn ? undefined : t('list.emptyHint')}
          />
        }
        renderSectionHeader={({ section }) => (
          <DayHeader>
            <Txt $variant="label">{section.title}</Txt>
            {section.total ? <Txt $variant="label">{section.total}</Txt> : null}
          </DayHeader>
        )}
        renderItem={renderItem}
      />
      <ActionSheet
        visible={selected !== null}
        title={
          selected
            ? `${entryTitle(selected, names, t)} · ${f.money(selected.amountMinor, selected.currency as CurrencyCode)}`
            : ''
        }
        subtitle={selected ? f.longDate(selected.occurredOn) : undefined}
        actions={actions}
        onClose={() => setSelected(null)}
      />
    </>
  );
}

function entryTitle(e: Entry, names: Names, t: (k: string) => string) {
  const base = e.description || (e.categoryId ? names.category(e.categoryId).name : '');
  const title = base || t('list.noDescription');
  return e.label ? `${title} (${e.label})` : title;
}

/** Ações do item conforme o estado: editar, confirmar ou desfazer, duplicar, excluir. */
function entryActions(
  e: Entry,
  today: string,
  isIncome: boolean,
  t: (k: string) => string,
): SheetAction[] {
  const state = entryState(e, today);
  const recurring = e.ruleId !== null && e.occurrenceDate !== null;
  const out: SheetAction[] = [
    {
      label: t('actions.edit'),
      icon: 'create-outline',
      onPress: () =>
        e.stored
          ? router.push(`/transaction/${e.id}`)
          : router.push(`/transaction/occurrence?ruleId=${e.ruleId}&date=${e.occurredOn}`),
    },
  ];
  if (state !== 'done') {
    out.push({
      label: t(isIncome ? 'actions.markReceived' : 'actions.markPaid'),
      icon: 'checkmark-circle-outline',
      tone: 'income',
      onPress: () =>
        e.stored ? confirmTransaction(e.id) : confirmOccurrence(e.ruleId!, e.occurredOn),
    });
  } else if (e.stored) {
    out.push({
      label: t('actions.unconfirm'),
      icon: 'time-outline',
      tone: 'warning',
      onPress: () => unconfirmTransaction(e.id),
    });
  }
  if (e.stored) {
    out.push({
      label: t('actions.duplicate'),
      icon: 'copy-outline',
      onPress: () => router.push(`/transaction/new?copyFrom=${e.id}`),
    });
  }
  if (e.ruleId) {
    out.push({
      label: t('actions.openRule'),
      icon: 'repeat',
      onPress: () => router.push(`/recurrence/${e.ruleId}`),
    });
  }
  out.push({
    label: t('actions.delete'),
    icon: 'trash-outline',
    tone: 'expense',
    onPress: async () => {
      if (recurring) {
        const scope = await chooseScope('delete');
        if (scope) await deleteOccurrence(scope, e.ruleId!, e.occurrenceDate!);
      } else if (e.installmentGroupId) {
        const scope = await chooseScope('delete', true);
        if (scope) await deleteInstallments(scope, e.id);
      } else if (await confirmDestructive(t('tx.deleteTitle'), t('tx.deleteMessage'))) {
        await deleteTransaction(e.id);
      }
    },
  });
  return out;
}

function ActiveFilter({ label, onClear }: { label: string; onClear: () => void }) {
  const { t } = useTranslation();
  return (
    <FilterTag
      onPress={onClear}
      accessibilityRole="button"
      accessibilityLabel={t('list.clearFilter', { name: label })}
    >
      <Txt $variant="caption" $bold>
        {label}
      </Txt>
      <Icon name="close" size={14} tone="textSecondary" />
    </FilterTag>
  );
}

function SummaryCard({
  b,
  isIncome,
  onOverdue,
}: {
  b: Breakdown | null;
  isIncome: boolean;
  onOverdue: () => void;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const currency = (b?.currency ?? 'BRL') as CurrencyCode;
  return (
    <Card style={{ gap: 8 }}>
      <Row $between>
        <Txt $variant="label" $upper>
          {t('list.total')}
          {b ? ` · ${b.currency}` : ''}
        </Txt>
        <Txt $variant="caption">{t('list.count', { count: b?.count ?? 0 })}</Txt>
      </Row>
      <Txt $variant="title" $tone={isIncome ? 'income' : 'expense'}>
        {f.money(b?.totalMinor ?? 0, currency)}
      </Txt>
      <Row $between>
        <Stack>
          <Txt $variant="caption">{t('list.done')}</Txt>
          <Txt $bold>{f.money(b?.doneMinor ?? 0, currency)}</Txt>
        </Stack>
        <Stack style={{ alignItems: 'flex-end' }}>
          <Txt $variant="caption">{t('list.planned')}</Txt>
          <Txt $bold $tone="warning">
            {f.money(b?.plannedMinor ?? 0, currency)}
          </Txt>
        </Stack>
      </Row>
      {b && b.overdueCount > 0 ? (
        <Pressable onPress={onOverdue} accessibilityRole="button">
          <Row $gap={6}>
            <Icon name="alert-circle" size={16} tone="expense" />
            <Txt $tone="expense" $flex>
              {t('list.overdueSummary', {
                count: b.overdueCount,
                amount: f.money(b.overdueMinor, currency),
              })}
            </Txt>
          </Row>
        </Pressable>
      ) : null}
    </Card>
  );
}

const EntryRow = memo(function EntryRow({
  entry,
  today,
  names,
  onPress,
  onMore,
}: {
  entry: Entry;
  today: string;
  names: Names;
  onPress: (e: Entry) => void;
  onMore: (e: Entry) => void;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const isIncome = entry.type === 'INCOME';
  const state = entryState(entry, today);
  const cat = names.entryCategory(entry);
  const amount = f.money(entry.amountMinor, entry.currency as CurrencyCode);
  const title = entryTitle(entry, names, t);
  const stateLabel =
    state === 'overdue' ? t('list.overdue') : state === 'planned' ? t('list.planned') : null;
  const sub = [cat.name, names.account(entry.accountId)].join(' · ');

  return (
    <RowWrap style={{ opacity: state === 'done' ? 1 : 0.92 }}>
      <RowMain
        onPress={() => onPress(entry)}
        onLongPress={() => onMore(entry)}
        accessibilityRole="button"
        accessibilityLabel={[title, sub, amount, stateLabel].filter(Boolean).join(', ')}
        accessibilityHint={t('list.rowHint')}
      >
        <IconCircle name={cat.icon ?? 'pricetag'} color={cat.color} />
        <Stack $flex>
          <Txt $bold numberOfLines={1}>
            {entry.ruleId ? '↻ ' : ''}
            {title}
          </Txt>
          <Txt $variant="caption" numberOfLines={1}>
            {sub}
          </Txt>
          {stateLabel ? (
            <Txt $variant="caption" $bold $tone={state === 'overdue' ? 'expense' : 'warning'}>
              {stateLabel}
            </Txt>
          ) : null}
        </Stack>
        <Txt $bold $tone={state === 'done' ? (isIncome ? 'income' : 'expense') : 'textSecondary'}>
          {isIncome ? '+' : '−'} {amount}
        </Txt>
      </RowMain>
      {state !== 'done' ? (
        <SmallButton
          icon="checkmark"
          title={t(isIncome ? 'home.received' : 'home.pay')}
          accessibilityLabel={`${t(isIncome ? 'home.received' : 'home.pay')}: ${title}`}
          onPress={() =>
            entry.stored
              ? confirmTransaction(entry.id)
              : confirmOccurrence(entry.ruleId!, entry.occurredOn)
          }
        />
      ) : null}
      <Pressable
        onPress={() => onMore(entry)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t('list.moreActions', { name: title })}
      >
        <Icon name="ellipsis-vertical" size={18} tone="textSecondary" />
      </Pressable>
    </RowWrap>
  );
});
