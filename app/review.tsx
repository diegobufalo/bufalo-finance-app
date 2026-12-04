import { Stack as RouterStack } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IncomeExpenseBars } from '@/components/charts';
import { Chip } from '@/components/filters';
import { PrimaryButton, SecondaryButton } from '@/components/form';
import { Card, Icon, type IconName, Row, ScrollScreen, Stack, Txt } from '@/components/ui';
import { useAccounts, useAssets, useCategoryMap, useYearRows } from '@/db/queries';
import { isInvestment } from '@/domain/balance';
import { CURRENCY_CODES, type CurrencyCode } from '@/domain/currency';
import { todayISO } from '@/domain/dates';
import { yearReview } from '@/domain/yearReview';
import { useFormat } from '@/i18n';

/** Retrospectiva do ano, uma tela de cada vez: totais, campeões, aportes e patrimônios. */
export default function YearReviewRoute() {
  const { t } = useTranslation();
  const f = useFormat();
  const today = todayISO();
  // Até novembro, o ano mais recente completo é o anterior; em dezembro já vale o atual.
  const [year, setYear] = useState(() =>
    String(Number(today.slice(0, 4)) - (today.slice(5, 7) === '12' ? 0 : 1)),
  );
  const [step, setStep] = useState(0);
  const rows = useYearRows(year);
  const { data: accounts } = useAccounts(true);
  const categories = useCategoryMap();
  const assets = useAssets(true);

  const currencies = useMemo(() => {
    const used = new Set(rows.map((r) => r.currency));
    return CURRENCY_CODES.filter((c) => used.has(c));
  }, [rows]);
  const [chosen, setChosen] = useState<CurrencyCode | null>(null);
  const currency = chosen && currencies.includes(chosen) ? chosen : (currencies[0] ?? 'BRL');
  const invest = useMemo(
    () => new Set((accounts ?? []).filter(isInvestment).map((a) => a.id)),
    [accounts],
  );
  const y = useMemo(
    () => yearReview(rows, year, currency, invest, today),
    [rows, year, currency, invest, today],
  );
  const catName = (id: string | null) =>
    (id ? categories.get(id)?.name : undefined) ?? t('reports.noCategory');

  const slides: { icon: IconName; title: string; body: ReactNode }[] = [
    {
      icon: 'calendar-outline',
      title: t('review.total', { year }),
      body: (
        <>
          <Big tone="expense">{f.money(y.expenseMinor, currency)}</Big>
          <Txt $align="center">
            {t('review.totalDetail', {
              income: f.money(y.incomeMinor, currency),
              balance: f.signed(y.incomeMinor - y.expenseMinor, currency),
            })}
          </Txt>
          <IncomeExpenseBars
            data={y.monthly.map((m) => ({
              label: f.monthShort(`${m.month}-01`).slice(0, 1),
              income: 0,
              expense: m.expenseMinor,
            }))}
            describe={(d) => `${d.label}: ${f.money(d.expense, currency)}`}
          />
        </>
      ),
    },
    {
      icon: 'trophy-outline',
      title: t('review.topCategory'),
      body: y.topCategory ? (
        <>
          <Big>{catName(y.topCategory.categoryId)}</Big>
          <Txt $align="center">
            {t('review.topCategoryDetail', {
              amount: f.money(y.topCategory.totalMinor, currency),
              percent: Math.round(y.topCategory.share * 100),
            })}
          </Txt>
        </>
      ) : (
        <Txt $align="center">{t('review.nothing')}</Txt>
      ),
    },
    {
      icon: 'flame-outline',
      title: t('review.biggest'),
      body: y.biggestExpense ? (
        <>
          <Big tone="expense">{f.money(y.biggestExpense.amountMinor, currency)}</Big>
          <Txt $align="center">
            {[
              y.biggestExpense.description || catName(y.biggestExpense.categoryId),
              f.date(y.biggestExpense.occurredOn),
            ].join(' · ')}
          </Txt>
        </>
      ) : (
        <Txt $align="center">{t('review.nothing')}</Txt>
      ),
    },
    {
      icon: 'leaf-outline',
      title: t('review.cheapest'),
      body: y.cheapestMonth ? (
        <>
          <Big tone="income">{f.monthYear(`${y.cheapestMonth.month}-01`)}</Big>
          <Txt $align="center">
            {t('review.cheapestDetail', {
              amount: f.money(y.cheapestMonth.totalMinor, currency),
              average: f.money(Math.round(y.expenseMinor / 12), currency),
            })}
          </Txt>
        </>
      ) : (
        <Txt $align="center">{t('review.nothing')}</Txt>
      ),
    },
    {
      icon: 'trending-up',
      title: t('review.invested'),
      body: (
        <>
          <Big tone="income">{f.money(y.investedMinor, currency)}</Big>
          <Txt $align="center">
            {y.investedMinor > 0
              ? t('review.investedDetail', {
                  amount: f.money(Math.round(y.investedMinor / 12), currency),
                })
              : t('review.investedNone')}
          </Txt>
        </>
      ),
    },
    {
      icon: 'home-outline',
      title: t('review.assets'),
      body:
        y.assetCosts.length > 0 ? (
          <Stack $gap={8}>
            {y.assetCosts.map((a) => (
              <Row key={a.assetId} $between>
                <Txt>{assets.find((x) => x.id === a.assetId)?.name ?? '?'}</Txt>
                <Txt $bold>{f.money(a.totalMinor, currency)}</Txt>
              </Row>
            ))}
          </Stack>
        ) : (
          <Txt $align="center">{t('review.assetsNone')}</Txt>
        ),
    },
  ];
  const slide = slides[Math.min(step, slides.length - 1)];
  const last = step >= slides.length - 1;

  return (
    <>
      <RouterStack.Screen options={{ title: t('review.title', { year }) }} />
      <ScrollScreen bottomInset={32}>
        <Row $between>
          <Chip
            label={`‹ ${Number(year) - 1}`}
            active={false}
            onPress={() => {
              setYear(String(Number(year) - 1));
              setStep(0);
            }}
          />
          <Txt $variant="caption">
            {step + 1} / {slides.length}
          </Txt>
          <Chip
            label={`${Number(year) + 1} ›`}
            active={false}
            onPress={() => {
              if (Number(year) >= Number(today.slice(0, 4))) return;
              setYear(String(Number(year) + 1));
              setStep(0);
            }}
          />
        </Row>
        {currencies.length > 1 ? (
          <Row>
            {currencies.map((c) => (
              <Chip key={c} label={c} active={c === currency} onPress={() => setChosen(c)} />
            ))}
          </Row>
        ) : null}
        <Card style={{ gap: 16, alignItems: 'stretch', paddingVertical: 32 }} testID="review-slide">
          <Row style={{ justifyContent: 'center' }}>
            <Icon name={slide.icon} size={40} tone="primary" />
          </Row>
          <Txt $variant="heading" $align="center">
            {slide.title}
          </Txt>
          {slide.body}
        </Card>
        {last ? null : <PrimaryButton title={t('review.next')} onPress={() => setStep(step + 1)} />}
        {step > 0 ? (
          <SecondaryButton
            icon="arrow-back"
            title={t('review.back')}
            onPress={() => setStep(step - 1)}
          />
        ) : null}
      </ScrollScreen>
    </>
  );
}

function Big({ children, tone }: { children: ReactNode; tone?: 'income' | 'expense' }) {
  return (
    <Txt $variant="title" $align="center" $tone={tone ?? 'text'}>
      {children}
    </Txt>
  );
}
