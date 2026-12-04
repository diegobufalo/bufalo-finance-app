import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShareBar, ValueBars } from '@/components/charts';
import { Chip } from '@/components/filters';
import { Card, Divider, Row, ScrollScreen, SectionTitle, Txt } from '@/components/ui';
import { useAccounts, useLedger, useNetWorthAssets } from '@/db/queries';
import { CURRENCY_CODES, type CurrencyCode } from '@/domain/currency';
import { todayISO } from '@/domain/dates';
import { netWorthHistory } from '@/domain/networth';
import { useFormat } from '@/i18n';

/**
 * Patrimônio líquido: dinheiro + investido + patrimônios - dívida do cartão, por moeda, com o
 * fim de cada um dos últimos 12 meses e a divisão do total por grupo.
 */
export default function NetWorthScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const { data: accounts } = useAccounts(true);
  const ledger = useLedger();
  const assets = useNetWorthAssets();
  const today = todayISO();

  const currencies = useMemo(() => {
    const used = new Set([
      ...(accounts ?? []).map((a) => a.currency),
      ...assets.map((a) => a.currency),
    ]);
    return CURRENCY_CODES.filter((c) => used.has(c));
  }, [accounts, assets]);
  const [chosen, setChosen] = useState<CurrencyCode | null>(null);
  const currency = chosen && currencies.includes(chosen) ? chosen : (currencies[0] ?? 'BRL');

  const history = useMemo(
    () => netWorthHistory(accounts ?? [], ledger, assets, currency, today),
    [accounts, ledger, assets, currency, today],
  );
  const now = history[history.length - 1];
  const prev = history[history.length - 2];
  if (!now) return null;

  const groups = [
    { key: 'cash', value: now.cashMinor },
    { key: 'invested', value: now.investedMinor },
    { key: 'PROPERTY', value: now.assetsMinor.PROPERTY },
    { key: 'VEHICLE', value: now.assetsMinor.VEHICLE },
    { key: 'OTHER', value: now.assetsMinor.OTHER },
  ].filter((g) => g.value !== 0);
  const gross = groups.reduce((s, g) => s + Math.max(0, g.value), 0);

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
        <Txt $variant="label">{t('netWorth.total')}</Txt>
        <Txt $variant="amount" $tone={now.totalMinor < 0 ? 'expense' : 'text'} testID="net-worth">
          {f.money(now.totalMinor, currency)}
        </Txt>
        {prev ? (
          <Txt $variant="caption">
            {t('netWorth.sinceLastMonth', {
              amount: f.signed(now.totalMinor - prev.totalMinor, currency),
            })}
          </Txt>
        ) : null}
      </Card>

      <SectionTitle>{t('netWorth.breakdown')}</SectionTitle>
      <Card style={{ gap: 12 }}>
        {groups.map((g) => (
          <ShareBar
            key={g.key}
            label={t(`netWorth.groups.${g.key}`)}
            value={f.money(g.value, currency)}
            share={gross > 0 ? Math.max(0, g.value) / gross : 0}
          />
        ))}
        {now.debtMinor !== 0 ? (
          <>
            <Divider />
            <Row $between>
              <Txt>{t('netWorth.groups.debt')}</Txt>
              <Txt $bold $tone="expense">
                {f.signed(-now.debtMinor, currency)}
              </Txt>
            </Row>
          </>
        ) : null}
        {groups.length === 0 && now.debtMinor === 0 ? (
          <Txt $variant="caption">{t('reports.noData')}</Txt>
        ) : null}
      </Card>

      <SectionTitle>{t('netWorth.history')}</SectionTitle>
      <Card>
        <ValueBars
          data={history.map((p) => ({ label: f.monthShort(p.date), value: p.totalMinor }))}
          describe={(d) => `${d.label}: ${f.money(d.value, currency)}`}
        />
        <Txt $variant="caption">{t('netWorth.historyHint')}</Txt>
      </Card>
    </ScrollScreen>
  );
}
