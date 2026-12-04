import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import { useGoalMovements, useGoals, useSettings, useSimulationInput } from '@/db/queries';
import { isAvailable } from '@/domain/balance';
import { reservedByAccount } from '@/domain/goals';
import { simulate, spendablePerDay } from '@/domain/simulation';
import { useFormat } from '@/i18n';
import { Card, Icon, Row, Stack, Txt } from './ui';

/** "Quanto posso gastar hoje", com a conta feita ao tocar. */
export function SpendableToday({ currency }: { currency: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  const settings = useSettings();
  const input = useSimulationInput();
  const goals = useGoals();
  const movements = useGoalMovements();
  const [open, setOpen] = useState(false);
  const withBudget = settings?.spendableIncludesBudget ?? false;

  const result = useMemo(() => {
    const [month] = simulate(withBudget ? input : { ...input, budgets: [] }, 1);
    const types = new Map(input.accounts.map((a) => [a.id, a.type ?? '']));
    const reserved = reservedByAccount(goals, movements, types);
    const reservedMinor = input.accounts
      .filter((a) => isAvailable(a) && a.currency === currency)
      .reduce((s, a) => s + (reserved.get(a.id) ?? 0), 0);
    const end = month?.available.get(currency as never) ?? 0;
    return { end, reservedMinor, ...spendablePerDay(end, reservedMinor, input.today) };
  }, [input, goals, movements, currency, withBudget]);

  return (
    <Pressable
      onPress={() => setOpen((v) => !v)}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
    >
      <Card>
        <Row $between>
          <Stack>
            <Txt $variant="label">{t('spendable.title')}</Txt>
            <Txt
              $variant="heading"
              $tone={result.perDayMinor > 0 ? 'income' : 'expense'}
              testID="spendable-today"
            >
              {t('spendable.perDay', { amount: f.money(result.perDayMinor, currency) })}
            </Txt>
          </Stack>
          <Icon name={open ? 'chevron-up' : 'information-circle-outline'} tone="textSecondary" />
        </Row>
        {open ? (
          <Stack $gap={4}>
            <Row $between>
              <Txt $variant="caption">
                {t(withBudget ? 'spendable.endWithBudget' : 'spendable.end')}
              </Txt>
              <Txt>{f.money(result.end, currency)}</Txt>
            </Row>
            {result.reservedMinor ? (
              <Row $between>
                <Txt $variant="caption">{t('spendable.reserved')}</Txt>
                <Txt>{f.signed(-result.reservedMinor, currency)}</Txt>
              </Row>
            ) : null}
            <Row $between>
              <Txt $variant="caption">{t('spendable.days', { count: result.days })}</Txt>
              <Txt>÷ {result.days}</Txt>
            </Row>
          </Stack>
        ) : null}
      </Card>
    </Pressable>
  );
}
