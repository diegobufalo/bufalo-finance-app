import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { Card, ListRow, Screen, ScrollScreen, Txt } from '@/components/ui';
import { useAssets } from '@/db/queries';
import { useFormat } from '@/i18n';

export default function AssetsScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const data = useAssets(true);

  return (
    <Screen>
      <ScrollScreen>
        {data.length === 0 ? (
          <EmptyState
            icon="home-outline"
            title={t('asset.empty')}
            subtitle={t('asset.emptyHint')}
          />
        ) : null}
        {data.map((a) => {
          const value = a.valueMinor !== null ? f.money(a.valueMinor, a.currency) : '-';
          const sub = [t(`asset.kinds.${a.kind}`)]
            .concat(a.valuedOn ? [t('asset.updatedOn', { date: f.date(a.valuedOn) })] : [])
            .concat(a.archived ? [t('asset.archived')] : [])
            .join(' · ');
          return (
            <Card key={a.id} style={{ paddingVertical: 4, opacity: a.archived ? 0.6 : 1 }}>
              <ListRow
                icon={a.icon ?? 'cube'}
                iconColor={a.color}
                title={a.name}
                subtitle={sub}
                accessibilityLabel={`${a.name}, ${sub}, ${value}`}
                onPress={() => router.push(`/asset/${a.id}`)}
                right={<Txt $bold>{value}</Txt>}
              />
            </Card>
          );
        })}
      </ScrollScreen>
      <Fab onPress={() => router.push('/asset/new')} />
    </Screen>
  );
}
