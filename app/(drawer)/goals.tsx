import { router } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BudgetBar } from '@/components/BudgetBar';
import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { Chip, MonthStepper } from '@/components/filters';
import { Segmented } from '@/components/form';
import { SavingGoals } from '@/components/SavingGoals';
import { Card, Row, Screen, ScrollScreen, SectionTitle, Txt } from '@/components/ui';
import { useBudgets, useCategoryMap, useSettings, useSpendRows } from '@/db/queries';
import { budgetTotals, monthBudgets, spendingByMonth } from '@/domain/budget';
import { CURRENCY_CODES, type CurrencyCode } from '@/domain/currency';
import { endOfMonthISO, monthKey, todayISO } from '@/domain/dates';
import { initialPeriod, type Period } from '@/domain/period';
import { useFormat } from '@/i18n';

type Tab = 'spending' | 'saving';

/** Metas: de gasto (orçamento por categoria) e de guardar (investimentos e caixinhas). */
export default function GoalsScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('spending');
  const tabs = (
    <Segmented<Tab>
      options={[
        { label: t('goals.spending'), value: 'spending' },
        { label: t('goals.saving'), value: 'saving' },
      ]}
      value={tab}
      onChange={setTab}
    />
  );
  return tab === 'spending' ? <SpendingGoals tabs={tabs} /> : <SavingGoals tabs={tabs} />;
}

/** Orçamento do mês por categoria, com o quanto já foi gasto. */
function SpendingGoals({ tabs }: { tabs: ReactNode }) {
  const { t } = useTranslation();
  const f = useFormat();
  const settings = useSettings();
  const budgets = useBudgets();
  const categories = useCategoryMap();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(todayISO()));
  const month = monthKey(period.ref);
  const includeProjected = settings?.budgetIncludesProjected ?? false;
  const rows = useSpendRows(includeProjected, endOfMonthISO(period.ref));

  const currencies = useMemo(() => {
    const used = new Set(budgets.map((b) => b.currency));
    return CURRENCY_CODES.filter((c) => used.has(c));
  }, [budgets]);
  const [chosen, setChosen] = useState<CurrencyCode | null>(null);
  const currency =
    chosen && currencies.includes(chosen)
      ? chosen
      : (currencies[0] ?? ((settings?.currency ?? 'BRL') as CurrencyCode));

  const list = useMemo(
    () => monthBudgets(budgets, spendingByMonth(rows, currency, includeProjected), month, currency),
    [budgets, rows, currency, includeProjected, month],
  );
  const totals = budgetTotals(list);

  return (
    <Screen>
      <ScrollScreen>
        {tabs}
        <MonthStepper period={period} onChange={setPeriod} />
        {currencies.length > 1 ? (
          <Row>
            {currencies.map((c) => (
              <Chip key={c} label={c} active={c === currency} onPress={() => setChosen(c)} />
            ))}
          </Row>
        ) : null}

        {list.length === 0 ? (
          <EmptyState
            icon="speedometer-outline"
            title={t('budget.empty')}
            subtitle={t('budget.emptyHint')}
          />
        ) : (
          <>
            <Card>
              <BudgetBar
                level={totals.level}
                label={t('budget.total')}
                value={f.money(totals.spentMinor, currency)}
                share={totals.availableMinor > 0 ? totals.spentMinor / totals.availableMinor : 0}
                detail={t('budget.of', { amount: f.money(totals.availableMinor, currency) })}
              />
              <Txt $variant="caption">
                {t(includeProjected ? 'budget.countsProjected' : 'budget.countsDone')}
              </Txt>
            </Card>
            <SectionTitle>{t('budget.byCategory')}</SectionTitle>
            <Card style={{ gap: 14 }}>
              {list.map((b) => {
                const cat = categories.get(b.categoryId);
                const left = b.availableMinor - b.spentMinor;
                const detail = [
                  t('budget.of', { amount: f.money(b.availableMinor, currency) }),
                  left >= 0
                    ? t('budget.left', { amount: f.money(left, currency) })
                    : t('budget.over', { amount: f.money(-left, currency) }),
                ]
                  .concat(
                    b.carryMinor !== 0
                      ? [t('budget.carry', { amount: f.signed(b.carryMinor, currency) })]
                      : [],
                  )
                  .join(' · ');
                return (
                  <BudgetBar
                    key={b.categoryId}
                    level={b.level}
                    label={cat?.name ?? t('list.noCategory')}
                    value={f.money(b.spentMinor, currency)}
                    share={b.share}
                    detail={detail}
                    onPress={() => router.push(`/budget/edit?id=${b.budgetId}&month=${month}`)}
                  />
                );
              })}
            </Card>
          </>
        )}
      </ScrollScreen>
      <Fab onPress={() => router.push(`/budget/new?month=${month}`)} />
    </Screen>
  );
}
