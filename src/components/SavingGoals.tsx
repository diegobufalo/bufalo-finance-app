import { router } from 'expo-router';
import { type ReactNode, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useAccountsWithBalance,
  useGoalMovements,
  useGoals,
  useProjectionInput,
} from '@/db/queries';
import { monthKey, todayISO } from '@/domain/dates';
import {
  averageMonthlyExpenses,
  contributedInMonth,
  contributionLeft,
  monthsCovered,
  movementsBalance,
  reachMonth,
  usesMovements,
} from '@/domain/goals';
import type { Goal } from '@/db/schema';
import { useFormat } from '@/i18n';
import { ShareBar } from './charts';
import { EmptyState } from './EmptyState';
import { Fab } from './Fab';
import { Card, Icon, Row, Screen, ScrollScreen, SmallButton, Stack, Txt } from './ui';

/** Metas de guardar: aporte do mês, progresso até o alvo e ações de aportar ou guardar. */
export function SavingGoals({ tabs }: { tabs: ReactNode }) {
  const { t } = useTranslation();
  const goals = useGoals();
  return (
    <Screen>
      <ScrollScreen>
        {tabs}
        {goals.length === 0 ? (
          <EmptyState icon="trending-up" title={t('goals.empty')} subtitle={t('goals.emptyHint')} />
        ) : null}
        {goals.map((g) => (
          <GoalCard key={g.id} goal={g} />
        ))}
      </ScrollScreen>
      <Fab onPress={() => router.push('/goal/new')} />
    </Screen>
  );
}

function GoalCard({ goal }: { goal: Goal }) {
  const { t } = useTranslation();
  const f = useFormat();
  const today = todayISO();
  const month = monthKey(today);
  const accounts = useAccountsWithBalance(true);
  const movements = useGoalMovements();
  const { ledger } = useProjectionInput();

  const account = accounts.find((a) => a.id === goal.accountId);
  const boxed = usesMovements(goal, account?.type);
  const mine = useMemo(() => movements.filter((m) => m.goalId === goal.id), [movements, goal.id]);
  const saved = boxed ? movementsBalance(mine) : (account?.balanceMinor ?? 0);
  const contributed = boxed
    ? mine
        .filter((m) => m.amountMinor > 0 && monthKey(m.occurredOn) === month)
        .reduce((s, m) => s + m.amountMinor, 0)
    : goal.accountId
      ? contributedInMonth(goal.accountId, ledger, month)
      : 0;
  const planned = goal.monthlyContributionMinor ?? 0;
  const left = contributionLeft(goal, contributed);
  const cur = goal.currency;
  const average = goal.kind === 'EMERGENCY' ? averageMonthlyExpenses(ledger, today, cur) : 0;
  const reach =
    goal.targetMinor && planned > 0 ? reachMonth(goal.targetMinor, saved, planned, today) : null;

  return (
    <Card style={{ gap: 12 }}>
      <Row $between>
        <Stack $flex>
          <Txt
            $bold
            onPress={() => router.push(`/goal/edit?id=${goal.id}`)}
            accessibilityRole="button"
          >
            {goal.name}
          </Txt>
          <Txt $variant="caption">
            {[t(`goals.kinds.${goal.kind}`), account?.name].filter(Boolean).join(' · ')}
          </Txt>
        </Stack>
        <Icon name="chevron-forward" size={16} tone="textSecondary" />
      </Row>
      <Row $between>
        <Txt $variant="caption">{t('goals.saved')}</Txt>
        <Txt $variant="heading" testID={`goal-saved-${goal.id}`}>
          {f.money(saved, cur)}
        </Txt>
      </Row>
      {planned > 0 ? (
        <ShareBar
          label={t('goals.thisMonth')}
          value={f.money(contributed, cur)}
          share={contributed / planned}
          detail={t('goals.ofPlanned', { amount: f.money(planned, cur) })}
        />
      ) : null}
      {goal.targetMinor ? (
        <ShareBar
          label={t('goals.target')}
          value={f.money(goal.targetMinor, cur)}
          share={saved / goal.targetMinor}
          detail={
            reach
              ? t('goals.reachIn', { month: f.monthYear(`${reach}-01`) })
              : `${Math.round((saved / goal.targetMinor) * 100)}%`
          }
        />
      ) : null}
      {goal.kind === 'EMERGENCY' && average > 0 ? (
        <Txt $variant="caption">
          {t('goals.covers', {
            months: monthsCovered(saved, average),
            average: f.money(average, cur),
          })}
        </Txt>
      ) : null}
      <Row $gap={8} style={{ justifyContent: 'flex-end' }}>
        {boxed ? (
          <>
            <SmallButton
              icon="remove"
              title={t('goals.withdraw')}
              onPress={() => router.push(`/goal/move?id=${goal.id}&dir=out`)}
            />
            <SmallButton
              icon="add"
              title={t('goals.put')}
              onPress={() => router.push(`/goal/move?id=${goal.id}&dir=in`)}
            />
          </>
        ) : goal.accountId ? (
          <SmallButton
            icon="add"
            title={t('goals.contribute')}
            testID={`contribute-${goal.id}`}
            onPress={() =>
              router.push(
                `/transaction/new?type=TRANSFER&to=${goal.accountId}` +
                  (goal.sourceAccountId ? `&from=${goal.sourceAccountId}` : '') +
                  (left > 0 ? `&amount=${left}` : ''),
              )
            }
          />
        ) : null}
      </Row>
    </Card>
  );
}
