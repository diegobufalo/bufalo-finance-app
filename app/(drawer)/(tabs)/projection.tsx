import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AmountStepper } from '@/components/AmountStepper';
import { ProjectionBars } from '@/components/charts';
import { Chip } from '@/components/filters';
import { PrimaryButton, SecondaryButton, SwitchField } from '@/components/form';
import { Card, Divider, Row, ScrollScreen, SectionTitle, Txt } from '@/components/ui';
import { saveBudget, setGoalMonthly } from '@/db/mutations';
import { useAssets, useCategoryMap, useSimulationInput } from '@/db/queries';
import { isInvestment } from '@/domain/balance';
import { limitFor } from '@/domain/budget';
import { CURRENCY_CODES, type CurrencyCode } from '@/domain/currency';
import { monthKey } from '@/domain/dates';
import { simulate } from '@/domain/simulation';
import { useFormat } from '@/i18n';

const MONTHS = 12;

/**
 * Projeção de 12 meses do dinheiro disponível e investido, com as metas de gasto e os aportes
 * ajustáveis: mexer num valor refaz o gráfico na hora, e nada é gravado até "Aplicar".
 */
export default function ProjectionScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const input = useSimulationInput();
  const assets = useAssets();
  const categories = useCategoryMap();
  const [budgetOv, setBudgetOv] = useState<Map<string, number>>(() => new Map());
  const [goalOv, setGoalOv] = useState<Map<string, number>>(() => new Map());
  const [withAssets, setWithAssets] = useState(false);
  const [saving, setSaving] = useState(false);
  const month = monthKey(input.today);

  const currencies = useMemo(() => {
    const used = new Set(input.accounts.map((a) => a.currency));
    return CURRENCY_CODES.filter((c) => used.has(c));
  }, [input.accounts]);
  const [chosen, setChosen] = useState<CurrencyCode | null>(null);
  const currency = chosen && currencies.includes(chosen) ? chosen : (currencies[0] ?? 'BRL');

  const changed = budgetOv.size > 0 || goalOv.size > 0;
  const baseline = useMemo(() => simulate(input, MONTHS), [input]);
  const simulated = useMemo(
    () => (changed ? simulate(input, MONTHS, { budgets: budgetOv, goals: goalOv }) : baseline),
    [changed, input, budgetOv, goalOv, baseline],
  );
  const assetsTotal = useMemo(
    () =>
      withAssets
        ? assets.filter((a) => a.currency === currency).reduce((s, a) => s + (a.valueMinor ?? 0), 0)
        : 0,
    [withAssets, assets, currency],
  );

  // Metas de gasto que valem no mês atual e metas de investimento numa corretora.
  const budgetRows = useMemo(() => {
    const cats = [
      ...new Set(input.budgets.filter((b) => b.currency === currency).map((b) => b.categoryId)),
    ];
    return cats
      .map((c) => limitFor(input.budgets, c, currency, month))
      .filter((r) => r !== undefined)
      .sort((a, b) => b.amountMinor - a.amountMinor);
  }, [input.budgets, currency, month]);
  const goalRows = useMemo(() => {
    const types = new Map(input.accounts.map((a) => [a.id, a.type]));
    return input.goals.filter(
      (g) =>
        g.currency === currency && !!g.accountId && isInvestment({ type: types.get(g.accountId) }),
    );
  }, [input.goals, input.accounts, currency]);

  const at = (list: typeof simulated, i: number) => ({
    available: list[i]?.available.get(currency) ?? 0,
    invested: list[i]?.invested.get(currency) ?? 0,
  });
  const lastIdx = simulated.length - 1;
  const end = at(simulated, lastIdx);
  const endBase = at(baseline, lastIdx);
  const endLabel = simulated[lastIdx] ? f.monthShort(simulated[lastIdx].endDate) : '';

  const setOv = (setter: typeof setBudgetOv, id: string, original: number, value: number) =>
    setter((cur) => {
      const next = new Map(cur);
      if (value === original) next.delete(id);
      else next.set(id, value);
      return next;
    });

  async function apply() {
    setSaving(true);
    try {
      for (const [id, amountMinor] of budgetOv) {
        const row = input.budgets.find((b) => b.id === id);
        if (!row) continue;
        await saveBudget({
          categoryId: row.categoryId,
          currency: row.currency as CurrencyCode,
          amountMinor,
          month: row.month ?? month,
          scope: row.month ? 'month' : 'always',
          rollover: row.rollover,
        });
      }
      for (const [id, v] of goalOv) await setGoalMonthly(id, v);
      setBudgetOv(new Map());
      setGoalOv(new Map());
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollScreen bottomInset={32}>
      {currencies.length > 1 ? (
        <Row>
          {currencies.map((c) => (
            <Chip key={c} label={c} active={c === currency} onPress={() => setChosen(c)} />
          ))}
        </Row>
      ) : null}

      <Card>
        <ProjectionBars
          data={simulated.map((m, i) => {
            const s = at(simulated, i);
            const b = at(baseline, i);
            return {
              label: f.monthShort(m.endDate),
              available: s.available,
              invested: s.invested + assetsTotal,
              baseAvailable: changed ? b.available : undefined,
              baseInvested: changed ? b.invested + assetsTotal : undefined,
            };
          })}
          describe={(d) =>
            `${d.label}: ${t('projection.available')} ${f.money(d.available, currency)}, ${t(
              withAssets ? 'projection.investedAndAssets' : 'projection.invested',
            )} ${f.money(d.invested, currency)}`
          }
        />
        <Row $gap={16}>
          <Txt $variant="caption" $tone="primary" $bold>
            ■ {t('projection.available')}
          </Txt>
          <Txt $variant="caption" $tone="income" $bold>
            ■ {t(withAssets ? 'projection.investedAndAssets' : 'projection.invested')}
          </Txt>
        </Row>
        <Divider />
        <Row $between>
          <Txt $variant="caption">{t('projection.availableAt', { month: endLabel })}</Txt>
          <Txt $bold $tone={end.available < 0 ? 'expense' : 'text'} testID="sim-available">
            {f.money(end.available, currency)}
          </Txt>
        </Row>
        <Row $between>
          <Txt $variant="caption">{t('projection.investedAt', { month: endLabel })}</Txt>
          <Txt $bold testID="sim-invested">
            {f.money(end.invested, currency)}
          </Txt>
        </Row>
        {withAssets ? (
          <Row $between>
            <Txt $variant="caption">{t('projection.assets')}</Txt>
            <Txt $bold>{f.money(assetsTotal, currency)}</Txt>
          </Row>
        ) : null}
        {changed ? (
          <Txt $variant="caption" $tone="primary" testID="sim-diff">
            {t('projection.diff', {
              available: f.signed(end.available - endBase.available, currency),
              invested: f.signed(end.invested - endBase.invested, currency),
              month: endLabel,
            })}
          </Txt>
        ) : null}
        <SwitchField
          label={t('projection.withAssets')}
          value={withAssets}
          onChange={setWithAssets}
        />
      </Card>

      {budgetRows.length > 0 ? (
        <>
          <SectionTitle>{t('projection.spendingGoals')}</SectionTitle>
          <Card style={{ gap: 12 }}>
            {budgetRows.map((r) => (
              <AmountStepper
                key={r.id}
                testID={`sim-budget-${r.categoryId}`}
                label={categories.get(r.categoryId)?.name ?? t('list.noCategory')}
                detail={r.month ? t('projection.onlyThisMonth') : undefined}
                value={budgetOv.get(r.id) ?? r.amountMinor}
                original={r.amountMinor}
                currency={currency}
                onChange={(v) => setOv(setBudgetOv, r.id, r.amountMinor, v)}
              />
            ))}
          </Card>
        </>
      ) : null}

      {goalRows.length > 0 ? (
        <>
          <SectionTitle>{t('projection.contributions')}</SectionTitle>
          <Card style={{ gap: 12 }}>
            {goalRows.map((g) => {
              const original = g.monthlyContributionMinor ?? 0;
              return (
                <AmountStepper
                  key={g.id}
                  testID={`sim-goal-${g.id}`}
                  label={g.name ?? ''}
                  value={goalOv.get(g.id) ?? original}
                  original={original}
                  currency={currency}
                  onChange={(v) => setOv(setGoalOv, g.id, original, v)}
                />
              );
            })}
          </Card>
        </>
      ) : null}

      {budgetRows.length === 0 && goalRows.length === 0 ? (
        <Txt $variant="caption">{t('projection.noGoals')}</Txt>
      ) : (
        <Txt $variant="caption">{t('projection.howItWorks')}</Txt>
      )}

      {changed ? (
        <>
          <PrimaryButton title={t('projection.apply')} onPress={apply} disabled={saving} />
          <SecondaryButton
            icon="arrow-undo"
            title={t('projection.discard')}
            onPress={() => {
              setBudgetOv(new Map());
              setGoalOv(new Map());
            }}
          />
        </>
      ) : null}
    </ScrollScreen>
  );
}
