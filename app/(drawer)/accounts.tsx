import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { Card, ListRow, Screen, ScrollScreen, Txt } from '@/components/ui';
import { useAccountsWithBalance } from '@/db/queries';
import { useFormat } from '@/i18n';

export default function AccountsScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const data = useAccountsWithBalance(true);

  return (
    <Screen>
      <ScrollScreen>
        {data.length === 0 ? (
          <EmptyState
            icon="card-outline"
            title={t('account.empty')}
            subtitle={t('account.emptyHint')}
          />
        ) : null}
        {data.map((item) => {
          const balance = f.money(item.balanceMinor, item.currency);
          const sub = [t(`account.typeLabels.${item.type}`), item.currency]
            .concat(item.archived ? [t('account.archived')] : [])
            .join(' · ');
          return (
            <Card key={item.id} style={{ paddingVertical: 4, opacity: item.archived ? 0.6 : 1 }}>
              <ListRow
                icon={item.icon ?? 'wallet'}
                iconColor={item.color}
                title={item.name}
                subtitle={sub}
                accessibilityLabel={`${item.name}, ${sub}, ${balance}`}
                onPress={() => router.push(`/account/${item.id}`)}
                right={
                  <Txt $bold $tone={item.balanceMinor < 0 ? 'expense' : 'text'}>
                    {balance}
                  </Txt>
                }
              />
            </Card>
          );
        })}
      </ScrollScreen>
      <Fab onPress={() => router.push('/account/new')} />
    </Screen>
  );
}
