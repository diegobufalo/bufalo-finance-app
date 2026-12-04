import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { SecondaryButton } from '@/components/form';
import { useTranslation } from 'react-i18next';
import { IncomeExpenseBars, ShareBar } from '@/components/charts';
import { Chip, MonthStepper } from '@/components/filters';
import { Card, Row, ScrollScreen, SectionTitle, Stack, Txt } from '@/components/ui';
import { useCategoryMap, useProjectionInput } from '@/db/queries';
import { isInvestment } from '@/domain/balance';
import { CURRENCY_CODES, type CurrencyCode } from '@/domain/currency';
import { monthKey, todayISO } from '@/domain/dates';
import { initialPeriod, type Period } from '@/domain/period';
import { monthlyProjection } from '@/domain/projection';
import { compareWithAverage, expensesByCategory, monthlyEvolution } from '@/domain/reports';
import { useFormat } from '@/i18n';

export default function ReportsScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const input = useProjectionInput();
  const categories = useCategoryMap();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(todayISO()));

  const currencies = useMemo(() => {
    const used = new Set(input.accounts.map((a) => a.currency));
    return CURRENCY_CODES.filter((c) => used.has(c));
  }, [input.accounts]);
  const [chosen, setChosen] = useState<CurrencyCode | null>(null);
  const currency = chosen && currencies.includes(chosen) ? chosen : (currencies[0] ?? 'BRL');

  const confirmed = useMemo(
    () => input.ledger.filter((r) => r.status === 'CONFIRMED'),
    [input.ledger],
  );
  const byCategory = useMemo(
    () => expensesByCategory(confirmed, monthKey(period.ref), currency),
    [confirmed, period.ref, currency],
  );
  // Maiores variações contra a média: só as que mudam pelo menos 20% e 10 unidades da moeda.
  const variations = useMemo(
    () =>
      compareWithAverage(confirmed, monthKey(period.ref), currency, todayISO())
        .filter(
          (v) => Math.abs(v.diffMinor) >= 1000 && (v.ratio === null || Math.abs(v.ratio) >= 0.2),
        )
        .slice(0, 4),
    [confirmed, period.ref, currency],
  );
  const evolution = useMemo(
    () => monthlyEvolution(confirmed, period.ref, 6, currency),
    [confirmed, period.ref, currency],
  );
  const projection = useMemo(
    () =>
      monthlyProjection({ ...input, accounts: input.accounts.filter((a) => !isInvestment(a)) }, 12),
    [input],
  );

  return (
    <ScrollScreen bottomInset={32}>
      {currencies.length > 1 ? (
        <Row>
          {currencies.map((c) => (
            <Chip key={c} label={c} active={c === currency} onPress={() => setChosen(c)} />
          ))}
        </Row>
      ) : null}
      <MonthStepper period={period} onChange={setPeriod} />

      <SectionTitle>{t('reports.byCategory')}</SectionTitle>
      <Card style={{ gap: 12 }}>
        {byCategory.length === 0 ? <Txt $variant="caption">{t('reports.noData')}</Txt> : null}
        {byCategory.map((c) => {
          const cat = c.categoryId ? categories.get(c.categoryId) : undefined;
          return (
            <ShareBar
              key={c.categoryId ?? 'none'}
              label={cat?.name ?? t('reports.noCategory')}
              value={f.money(c.totalMinor, currency)}
              share={c.share}
              color={cat?.color}
            />
          );
        })}
      </Card>

      {variations.length > 0 ? (
        <>
          <SectionTitle>{t('reports.vsAverage')}</SectionTitle>
          <Card style={{ gap: 12 }}>
            {variations.map((v) => {
              const cat = v.categoryId ? categories.get(v.categoryId) : undefined;
              const up = v.diffMinor > 0;
              return (
                <Row key={v.categoryId ?? 'none'} $between $gap={8}>
                  <Stack $flex>
                    <Txt numberOfLines={1}>{cat?.name ?? t('reports.noCategory')}</Txt>
                    <Txt $variant="caption">
                      {v.ratio === null
                        ? t('reports.newThisMonth')
                        : t(up ? 'reports.aboveAverage' : 'reports.belowAverage', {
                            percent: Math.round(Math.abs(v.ratio) * 100),
                            amount: f.money(v.expectedMinor, currency),
                          })}
                    </Txt>
                  </Stack>
                  <Txt $bold $tone={up ? 'expense' : 'income'}>
                    {f.signed(v.diffMinor, currency)}
                  </Txt>
                </Row>
              );
            })}
          </Card>
        </>
      ) : null}

      <SectionTitle>{t('reports.evolution')}</SectionTitle>
      <Card>
        <IncomeExpenseBars
          data={evolution.map((m) => ({
            label: f.monthShort(`${m.month}-01`),
            income: m.income,
            expense: m.expense,
          }))}
          describe={(d) =>
            `${d.label}: ${t('home.income')} ${f.money(d.income, currency)}, ${t('home.expenses')} ${f.money(d.expense, currency)}`
          }
        />
      </Card>

      <SecondaryButton
        icon="sparkles-outline"
        title={t('review.open')}
        onPress={() => router.push('/review')}
      />

      <SectionTitle>{t('reports.projection')}</SectionTitle>
      <Card>
        <Txt $variant="caption">{t('reports.projectionHint')}</Txt>
        {projection.map((m) => {
          const v = m.totals.get(currency) ?? 0;
          return (
            <Row key={m.month} $between style={{ paddingVertical: 4 }}>
              <Txt>{f.monthYear(m.endDate)}</Txt>
              <Txt $bold $tone={v < 0 ? 'expense' : 'text'}>
                {f.money(v, currency)}
              </Txt>
            </Row>
          );
        })}
      </Card>
    </ScrollScreen>
  );
}
