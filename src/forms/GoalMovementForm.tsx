import { Stack as RouterStack, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DateField,
  FormBody,
  HeaderSaveButton,
  MoneyInput,
  PrimaryButton,
} from '@/components/form';
import { Txt } from '@/components/ui';
import { addGoalMovement } from '@/db/mutations';
import { useGoal, useGoalMovements } from '@/db/queries';
import { type ISODate, todayISO } from '@/domain/dates';
import { movementsBalance } from '@/domain/goals';
import { useFormat } from '@/i18n';

/** Guardar dinheiro numa caixinha ou retirar dela. */
export function GoalMovementForm({
  goalId,
  direction,
}: {
  goalId: string;
  direction: 'in' | 'out';
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const goal = useGoal(goalId).data?.[0];
  const saved = movementsBalance(useGoalMovements().filter((m) => m.goalId === goalId));
  const [amountMinor, setAmountMinor] = useState(0);
  const [date, setDate] = useState<ISODate>(todayISO());
  const [error, setError] = useState<string | null>(null);
  const out = direction === 'out';

  async function handleSave() {
    if (amountMinor <= 0) return setError('amount_required');
    if (out && amountMinor > saved) return setError('withdraw_too_much');
    await addGoalMovement(goalId, out ? -amountMinor : amountMinor, date);
    router.back();
  }

  const title = t(out ? 'goals.withdraw' : 'goals.put');
  return (
    <>
      <RouterStack.Screen
        options={{ title, headerRight: () => <HeaderSaveButton onPress={handleSave} /> }}
      />
      <FormBody>
        {goal ? (
          <Txt $variant="caption">
            {t('goals.boxBalance', { name: goal.name, amount: f.money(saved, goal.currency) })}
          </Txt>
        ) : null}
        <MoneyInput
          testID="movement-amount"
          label={t('tx.amount')}
          valueMinor={amountMinor}
          onChangeMinor={setAmountMinor}
          currency={goal?.currency ?? 'BRL'}
          autoFocus
          error={error ? t(`errors.${error}`) : null}
        />
        <DateField label={t('tx.date')} value={date} onChange={setDate} />
        <PrimaryButton title={title} onPress={handleSave} />
      </FormBody>
    </>
  );
}
