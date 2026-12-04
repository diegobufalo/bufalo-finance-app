import { Stack as RouterStack, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { confirmDestructive } from '@/components/dialogs';
import {
  DangerButton,
  DateField,
  FormBody,
  HeaderSaveButton,
  MoneyInput,
  PickerField,
  PrimaryButton,
  SecondaryButton,
  Segmented,
  SwitchField,
  TextField,
} from '@/components/form';
import { Txt } from '@/components/ui';
import { createGoal, type GoalInput, setGoalArchived, updateGoal } from '@/db/mutations';
import { useAccounts, useGoal, useLedger } from '@/db/queries';
import { isAvailable, isInvestment } from '@/domain/balance';
import type { CurrencyCode } from '@/domain/currency';
import { addDaysISO, type ISODate, todayISO } from '@/domain/dates';
import {
  averageMonthlyExpenses,
  type GoalKind,
  GOAL_KINDS,
  suggestedMonthly,
} from '@/domain/goals';
import { useFormat } from '@/i18n';

const DEFAULT_EMERGENCY_MONTHS = 6;

/** Meta de investimento, caixinha ou reserva de emergência. */
export function GoalForm({ goalId }: { goalId?: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  const today = todayISO();
  const editing = !!goalId;
  const row = useGoal(goalId).data?.[0];
  const { data: accounts } = useAccounts();
  const ledger = useLedger();

  const [name, setName] = useState('');
  const [kind, setKind] = useState<GoalKind>('INVESTMENT');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [sourceAccountId, setSourceAccountId] = useState<string | null>(null);
  const [monthly, setMonthly] = useState(0);
  const [target, setTarget] = useState(0);
  const [hasDate, setHasDate] = useState(false);
  const [targetDate, setTargetDate] = useState<ISODate>(addDaysISO(today, 365));
  const [months, setMonths] = useState(String(DEFAULT_EMERGENCY_MONTHS));
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  if (!loaded) hydrate();
  function hydrate() {
    if (!editing) return setLoaded(true);
    if (!row) return;
    setName(row.name);
    setKind(row.kind);
    setAccountId(row.accountId);
    setSourceAccountId(row.sourceAccountId);
    setMonthly(row.monthlyContributionMinor ?? 0);
    setTarget(row.targetMinor ?? 0);
    setHasDate(!!row.targetDate);
    if (row.targetDate) setTargetDate(row.targetDate);
    setMonths(String(row.emergencyMonths ?? DEFAULT_EMERGENCY_MONTHS));
    setLoaded(true);
  }

  const all = accounts ?? [];
  const account = all.find((a) => a.id === accountId);
  const currency = (account?.currency ?? row?.currency ?? 'BRL') as CurrencyCode;
  // Investimento vai para corretora; caixinha fica numa conta com dinheiro disponível.
  const places = all.filter((a) =>
    kind === 'INVESTMENT' ? isInvestment(a) : kind === 'SAVING' ? isAvailable(a) : !a.archived,
  );
  const sources = all.filter((a) => isAvailable(a) && a.currency === currency);
  const toItem = (a: (typeof all)[number]) => ({
    label: a.name,
    value: a.id,
    icon: a.icon,
    color: a.color,
  });
  const average = kind === 'EMERGENCY' ? averageMonthlyExpenses(ledger, today, currency) : 0;
  const n = Math.max(1, Number.parseInt(months, 10) || 0);

  async function handleSave() {
    if (!name.trim()) return setError('name_required');
    if (!accountId) return setError('account_required');
    const input: GoalInput = {
      name: name.trim(),
      kind,
      accountId,
      sourceAccountId: kind === 'SAVING' ? null : sourceAccountId,
      currency,
      monthlyContributionMinor: monthly,
      targetMinor: target,
      targetDate: hasDate ? targetDate : null,
      emergencyMonths: n,
    };
    if (editing && goalId) await updateGoal(goalId, input);
    else await createGoal(input);
    router.back();
  }

  async function archive() {
    if (!goalId) return;
    if (
      !(await confirmDestructive(
        t('goals.archiveTitle'),
        t('goals.archiveMessage'),
        t('goals.archive'),
      ))
    )
      return;
    await setGoalArchived(goalId, true);
    router.back();
  }

  return (
    <>
      <RouterStack.Screen
        options={{
          title: editing ? t('goals.editTitle') : t('goals.newTitle'),
          headerRight: () => <HeaderSaveButton onPress={handleSave} />,
        }}
      />
      <FormBody>
        <TextField
          label={t('goals.name')}
          value={name}
          onChangeText={setName}
          placeholder={t('goals.namePlaceholder')}
          maxLength={60}
          error={error === 'name_required' ? t('errors.name_required') : null}
          testID="goal-name"
        />
        <Segmented<GoalKind>
          label={t('goals.kind')}
          options={GOAL_KINDS.map((k) => ({ label: t(`goals.kinds.${k}`), value: k }))}
          value={kind}
          onChange={(k) => {
            setKind(k);
            setAccountId(null);
          }}
        />
        <Txt $variant="caption">{t(`goals.kindHints.${kind}`)}</Txt>
        <PickerField
          label={t(kind === 'SAVING' ? 'goals.boxAccount' : 'goals.account')}
          items={places.map(toItem)}
          value={accountId}
          onSelect={setAccountId}
          placeholder={t('tx.selectAccount')}
          error={error === 'account_required' ? t('errors.account_required') : null}
        />
        {kind !== 'SAVING' ? (
          <PickerField
            label={t('goals.source')}
            hint={t('goals.sourceHint')}
            items={sources.map(toItem)}
            value={sourceAccountId}
            onSelect={setSourceAccountId}
            placeholder={t('tx.selectAccount')}
          />
        ) : null}
        <MoneyInput
          testID="goal-monthly"
          label={t('goals.monthly')}
          valueMinor={monthly}
          onChangeMinor={setMonthly}
          currency={currency}
        />
        {kind === 'EMERGENCY' ? (
          <>
            <TextField
              label={t('goals.emergencyMonths')}
              value={months}
              onChangeText={setMonths}
              keyboardType="number-pad"
              maxLength={2}
              hint={
                average > 0
                  ? t('goals.emergencyHint', {
                      average: f.money(average, currency),
                      months: n,
                      amount: f.money(average * n, currency),
                    })
                  : t('goals.emergencyNoData')
              }
            />
            {average > 0 ? (
              <SecondaryButton
                icon="sparkles-outline"
                title={t('goals.useSuggestion')}
                onPress={() => setTarget(average * n)}
              />
            ) : null}
          </>
        ) : null}
        <MoneyInput
          testID="goal-target"
          label={t('goals.target')}
          valueMinor={target}
          onChangeMinor={setTarget}
          currency={currency}
        />
        <SwitchField label={t('goals.hasDate')} value={hasDate} onChange={setHasDate} />
        {hasDate ? (
          <>
            <DateField label={t('goals.targetDate')} value={targetDate} onChange={setTargetDate} />
            {target > 0 ? (
              <SecondaryButton
                icon="calculator-outline"
                title={t('goals.suggestMonthly', {
                  amount: f.money(suggestedMonthly(target, 0, today, targetDate), currency),
                })}
                onPress={() => setMonthly(suggestedMonthly(target, 0, today, targetDate))}
              />
            ) : null}
          </>
        ) : null}
        <PrimaryButton
          title={editing ? t('tx.saveChanges') : t('goals.create')}
          onPress={handleSave}
        />
        {editing ? <DangerButton title={t('goals.archive')} onPress={archive} /> : null}
      </FormBody>
    </>
  );
}
