import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { useMemo } from 'react';
import {
  Card,
  ListRow,
  Row,
  Screen,
  ScrollScreen,
  SectionTitle,
  SmallButton,
  Stack,
  Txt,
} from '@/components/ui';
import { useCategoryMap, useRecurrences, useSubscriptionCandidates } from '@/db/queries';
import { todayISO } from '@/domain/dates';
import { detectSubscriptions, yearlyCost } from '@/domain/subscriptions';
import { useFormat } from '@/i18n';

export default function RecurrencesScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const { data } = useRecurrences();
  const candidates = useSubscriptionCandidates();
  const categories = useCategoryMap();
  const found = useMemo(
    () =>
      detectSubscriptions(
        candidates,
        (data ?? []).map((r) => r.description),
        todayISO(),
      ),
    [candidates, data],
  );
  // Custo de um ano das recorrências de saída ativas, por moeda.
  const yearly = useMemo(() => {
    const out = new Map<string, number>();
    for (const r of data ?? []) {
      if (r.type !== 'EXPENSE' || !r.active) continue;
      out.set(r.currency, (out.get(r.currency) ?? 0) + yearlyCost(r));
    }
    return [...out];
  }, [data]);

  return (
    <Screen>
      <ScrollScreen>
        {yearly.length > 0 ? (
          <Card>
            <Txt $variant="label">{t('subscriptions.yearly')}</Txt>
            {yearly.map(([cur, v]) => (
              <Txt key={cur} $variant="heading" $tone="expense" testID={`yearly-${cur}`}>
                {f.money(v, cur)}
              </Txt>
            ))}
            <Txt $variant="caption">{t('subscriptions.yearlyHint')}</Txt>
          </Card>
        ) : null}
        {found.length > 0 ? (
          <>
            <SectionTitle>{t('subscriptions.found')}</SectionTitle>
            {found.map((s) => (
              <Card key={s.key} style={{ gap: 8 }}>
                <Row $between $gap={8}>
                  <Stack $flex>
                    <Txt $bold numberOfLines={1}>
                      {s.description}
                    </Txt>
                    <Txt $variant="caption">
                      {t('subscriptions.seen', {
                        count: s.count,
                        frequency: t(`subscriptions.freq.${s.frequency}`),
                        date: f.date(s.lastOn),
                      })}
                    </Txt>
                  </Stack>
                  <Stack>
                    <Txt $bold $tone="expense">
                      {f.money(s.amountMinor, s.currency)}
                    </Txt>
                    <Txt $variant="caption">
                      {t('subscriptions.perYear', { amount: f.money(yearlyCost(s), s.currency) })}
                    </Txt>
                  </Stack>
                </Row>
                <Row style={{ justifyContent: 'flex-end' }}>
                  <SmallButton
                    icon="repeat"
                    title={t('subscriptions.create')}
                    testID={`subscription-${s.key}`}
                    onPress={() =>
                      router.push({
                        pathname: '/recurrence/new',
                        params: {
                          account: s.accountId,
                          ...(s.categoryId && categories.has(s.categoryId)
                            ? { category: s.categoryId }
                            : {}),
                          amount: String(s.amountMinor),
                          description: s.description,
                          frequency: s.frequency,
                          start: s.nextOn,
                        },
                      })
                    }
                  />
                </Row>
              </Card>
            ))}
            <SectionTitle>{t('nav.recurrences')}</SectionTitle>
          </>
        ) : null}
        {!data || data.length === 0 ? (
          <EmptyState
            icon="repeat"
            title={t('recurrence.empty')}
            subtitle={t('recurrence.emptyHint')}
          />
        ) : null}
        {(data ?? []).map((item) => {
          const isIncome = item.type === 'INCOME';
          const parts = [
            t(`recurrence.freqText.${item.frequency}`, { count: item.intervalCount }),
            item.count ? t('recurrence.times', { count: item.count }) : null,
            !item.count && item.endDate
              ? t('recurrence.until', { date: f.date(item.endDate) })
              : null,
            item.accountName,
            item.autoConfirm ? t('recurrence.auto') : null,
            item.active ? null : t('recurrence.paused'),
          ].filter(Boolean);
          const amount = f.money(item.amountMinor, item.currency);
          const title = item.description || item.categoryName || t('nav.recurrences');
          return (
            <Card key={item.id} style={{ paddingVertical: 4, opacity: item.active ? 1 : 0.6 }}>
              <ListRow
                icon={item.categoryIcon ?? 'repeat'}
                iconColor={item.categoryColor}
                title={title}
                subtitle={parts.join(' · ')}
                accessibilityLabel={`${title}, ${parts.join(', ')}, ${amount}`}
                onPress={() => router.push(`/recurrence/${item.id}`)}
                right={
                  <Txt $bold $tone={isIncome ? 'income' : 'expense'}>
                    {isIncome ? '+' : '−'} {amount}
                  </Txt>
                }
              />
            </Card>
          );
        })}
      </ScrollScreen>
      <Fab icon="repeat" onPress={() => router.push('/recurrence/new')} />
    </Screen>
  );
}
