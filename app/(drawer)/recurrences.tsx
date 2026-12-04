import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { Card, ListRow, Screen, ScrollScreen, Txt } from '@/components/ui';
import { useRecurrences } from '@/db/queries';
import { useFormat } from '@/i18n';

export default function RecurrencesScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const { data } = useRecurrences();

  return (
    <Screen>
      <ScrollScreen>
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
