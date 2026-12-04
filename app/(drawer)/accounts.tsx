import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { Card, ListRow, Screen, ScrollScreen, Txt } from '@/components/ui';
import { useAccountsWithBalance, useCardInvoices, useGoalMovements, useGoals } from '@/db/queries';
import { isCreditCard } from '@/domain/balance';
import { reservedByAccount } from '@/domain/goals';
import { useMemo } from 'react';
import { useFormat } from '@/i18n';

export default function AccountsScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const data = useAccountsWithBalance(true);
  const cards = useCardInvoices();
  const goals = useGoals();
  const movements = useGoalMovements();
  // Caixinhas separam parte do saldo: a conta mostra também quanto está livre.
  const reserved = useMemo(
    () => reservedByAccount(goals, movements, new Map(data.map((a) => [a.id, a.type]))),
    [goals, movements, data],
  );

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
          // Cartão mostra o que ainda se deve (todas as faturas) e o limite que sobra.
          const card = isCreditCard(item) ? cards.get(item.id) : undefined;
          const amountMinor = card ? -card.debtMinor : item.balanceMinor;
          const balance = f.money(Math.abs(amountMinor), item.currency);
          const limit = item.creditLimitMinor ?? 0;
          const sub = [t(`account.typeLabels.${item.type}`), item.currency]
            .concat(
              card && limit > 0
                ? [
                    t('account.limitLeft', {
                      amount: f.money(limit - card.debtMinor, item.currency),
                    }),
                  ]
                : [],
            )
            .concat(
              reserved.get(item.id)
                ? [
                    t('account.free', {
                      amount: f.money(item.balanceMinor - reserved.get(item.id)!, item.currency),
                    }),
                  ]
                : [],
            )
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
                onPress={() => router.push(card ? `/card/${item.id}` : `/account/${item.id}`)}
                right={
                  <Txt $bold $tone={amountMinor < 0 ? 'expense' : 'text'}>
                    {card ? balance : f.money(item.balanceMinor, item.currency)}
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
