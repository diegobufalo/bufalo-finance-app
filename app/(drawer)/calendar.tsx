import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Chip, MonthStepper } from '@/components/filters';
import { type DayMarker, MonthCalendar } from '@/components/MonthCalendar';
import { useAppTheme } from '@/components/ThemeProvider';
import {
  Card,
  Divider,
  ListRow,
  Row,
  ScrollScreen,
  SectionTitle,
  Stack,
  Txt,
} from '@/components/ui';
import { useAccounts, useCardInvoices, useCategoryMap, useEntries, useLedger } from '@/db/queries';
import { isInvestment } from '@/domain/balance';
import { expensesByDay } from '@/domain/calendar';
import { CURRENCY_CODES, type CurrencyCode } from '@/domain/currency';
import { monthKey, todayISO } from '@/domain/dates';
import { entryState } from '@/domain/entries';
import { initialPeriod, type Period, periodRange } from '@/domain/period';
import { useFormat } from '@/i18n';

type DayItem = {
  key: string;
  title: string;
  detail: string;
  amountMinor: number;
  currency: string;
  tone: 'income' | 'expense' | 'transfer';
  icon: 'arrow-up-circle-outline' | 'arrow-down-circle-outline' | 'card-outline' | 'trending-up';
  onPress?: () => void;
};

/** Calendário do mês: saídas por dia, vencimentos, faturas e aportes; o dia tocado abre a lista. */
export default function CalendarScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const theme = useAppTheme();
  const today = todayISO();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(today));
  const month = monthKey(period.ref);
  const { from, to } = periodRange(period);
  const expenses = useEntries('EXPENSE', from, to);
  const income = useEntries('INCOME', from, to);
  const ledger = useLedger();
  const cards = useCardInvoices();
  const { data: accounts } = useAccounts(true);
  const categories = useCategoryMap();
  const [selected, setSelected] = useState<string | null>(today);

  const currencies = useMemo(() => {
    const used = new Set((accounts ?? []).map((a) => a.currency));
    return CURRENCY_CODES.filter((c) => used.has(c));
  }, [accounts]);
  const [chosen, setChosen] = useState<CurrencyCode | null>(null);
  const currency = chosen && currencies.includes(chosen) ? chosen : (currencies[0] ?? 'BRL');
  const names = useMemo(() => new Map((accounts ?? []).map((a) => [a.id, a])), [accounts]);

  const totals = useMemo(() => expensesByDay(expenses, currency), [expenses, currency]);

  // Itens de cada dia: lançamentos, faturas a pagar e aportes para corretoras.
  const byDay = useMemo(() => {
    const out = new Map<string, { items: DayItem[]; markers: Set<DayMarker> }>();
    const at = (d: string) => {
      if (!out.has(d)) out.set(d, { items: [], markers: new Set() });
      return out.get(d)!;
    };
    for (const e of [...expenses, ...income]) {
      if (e.currency !== currency) continue;
      const day = at(e.occurredOn);
      const state = entryState(e, today);
      if (e.type === 'EXPENSE' && state !== 'done') day.markers.add('due');
      const cat = e.categoryId ? categories.get(e.categoryId) : undefined;
      day.items.push({
        key: e.id,
        title: e.description || cat?.name || t('list.noCategory'),
        detail: [names.get(e.accountId)?.name, e.label, t(`calendar.states.${state}`)]
          .filter(Boolean)
          .join(' · '),
        amountMinor: e.type === 'EXPENSE' ? -e.amountMinor : e.amountMinor,
        currency: e.currency,
        tone: e.type === 'EXPENSE' ? 'expense' : 'income',
        icon: e.type === 'EXPENSE' ? 'arrow-up-circle-outline' : 'arrow-down-circle-outline',
        onPress: e.stored ? () => router.push(`/transaction/${e.id}`) : undefined,
      });
    }
    for (const [cardId, summary] of cards) {
      const card = names.get(cardId);
      if (!card || card.currency !== currency) continue;
      for (const inv of summary.invoices) {
        if (monthKey(inv.dueDate) !== month || inv.remainingMinor <= 0) continue;
        const day = at(inv.dueDate);
        day.markers.add('invoice');
        day.items.push({
          key: `inv-${cardId}-${inv.month}`,
          title: t('calendar.invoice', { card: card.name }),
          detail: t('calendar.invoiceDetail', { amount: f.money(inv.totalMinor, currency) }),
          amountMinor: -inv.remainingMinor,
          currency,
          tone: 'transfer',
          icon: 'card-outline',
          onPress: () => router.push(`/card/${cardId}`),
        });
      }
    }
    for (const r of ledger) {
      const dest = r.transferAccountId ? names.get(r.transferAccountId) : undefined;
      if (r.type !== 'TRANSFER' || !dest || !isInvestment(dest) || r.currency !== currency)
        continue;
      if (monthKey(r.occurredOn) !== month) continue;
      const day = at(r.occurredOn);
      day.markers.add('contribution');
      day.items.push({
        key: r.id,
        title: t('calendar.contribution', { account: dest.name }),
        detail: t(`calendar.states.${entryState(r, today)}`),
        amountMinor: r.amountMinor,
        currency,
        tone: 'transfer',
        icon: 'trending-up',
        onPress: () => router.push(`/transaction/${r.id}`),
      });
    }
    return out;
  }, [expenses, income, cards, ledger, names, categories, currency, month, today, t, f]);

  const markers = useMemo(
    () => new Map([...byDay].map(([d, v]) => [d, v.markers] as const)),
    [byDay],
  );
  const day = selected && monthKey(selected) === month ? selected : null;
  const items = day ? (byDay.get(day)?.items ?? []) : [];
  const monthTotal = [...totals.values()].reduce((s, v) => s + v, 0);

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
      <Card style={{ gap: 4 }}>
        <MonthCalendar
          month={month}
          currency={currency}
          totals={totals}
          markers={markers}
          today={today}
          selected={day}
          onSelect={setSelected}
        />
        <Row $gap={12} style={{ flexWrap: 'wrap', marginTop: 8 }}>
          <Txt $variant="caption" $tone="warning">
            ● {t('calendar.markers.due')}
          </Txt>
          <Txt $variant="caption" $tone="transfer">
            ● {t('calendar.markers.invoice')}
          </Txt>
          <Txt $variant="caption" $tone="income">
            ● {t('calendar.markers.contribution')}
          </Txt>
        </Row>
        <Txt $variant="caption">
          {t('calendar.monthTotal', { amount: f.money(monthTotal, currency) })}
        </Txt>
      </Card>

      {day ? (
        <>
          <SectionTitle>{f.dayHeader(day)}</SectionTitle>
          <Card>
            {items.length === 0 ? <Txt $variant="caption">{t('calendar.empty')}</Txt> : null}
            {items.map((it, i) => (
              <Stack key={it.key}>
                {i > 0 ? <Divider /> : null}
                <ListRow
                  icon={it.icon}
                  iconColor={theme.colors[it.tone]}
                  title={it.title}
                  subtitle={it.detail}
                  onPress={it.onPress}
                  right={
                    <Txt $bold $tone={it.tone}>
                      {f.signed(it.amountMinor, it.currency)}
                    </Txt>
                  }
                />
              </Stack>
            ))}
          </Card>
        </>
      ) : null}
    </ScrollScreen>
  );
}
