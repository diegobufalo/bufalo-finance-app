import { Stack as RouterStack, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { confirmDestructive } from '@/components/dialogs';
import {
  DangerButton,
  FormBody,
  HeaderSaveButton,
  MoneyInput,
  PickerField,
  PrimaryButton,
  Segmented,
  SwitchField,
} from '@/components/form';
import { Txt } from '@/components/ui';
import { deleteBudget, saveBudget } from '@/db/mutations';
import { useBudget, useBudgets, useCategories, useSettings } from '@/db/queries';
import { CURRENCY_CODES, CURRENCY_SYMBOLS, type CurrencyCode } from '@/domain/currency';
import { useFormat } from '@/i18n';

type Scope = 'always' | 'month';

/** Orçamento de uma categoria: todo mês ou só no mês escolhido, com ou sem sobra acumulada. */
export function BudgetForm({ budgetId, month }: { budgetId?: string; month: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  const editing = !!budgetId;
  const row = useBudget(budgetId).data?.[0];
  const all = useBudgets();
  const settings = useSettings();
  const { data: categories } = useCategories('EXPENSE');

  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [currency, setCurrency] = useState<CurrencyCode>('BRL');
  const [amountMinor, setAmountMinor] = useState(0);
  const [scope, setScope] = useState<Scope>('always');
  const [rollover, setRollover] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  if (!loaded) hydrate();
  function hydrate() {
    if (!editing) {
      if (!settings) return;
      setCurrency(settings.currency as CurrencyCode);
      setLoaded(true);
      return;
    }
    if (!row) return;
    setCategoryId(row.categoryId);
    setCurrency(row.currency as CurrencyCode);
    setAmountMinor(row.amountMinor);
    setScope(row.month ? 'month' : 'always');
    // A sobra acumulada é da linha de todo mês, mesmo quando se edita a de um mês só.
    const base = all.find(
      (b) => b.categoryId === row.categoryId && b.currency === row.currency && b.month === null,
    );
    setRollover(base?.rollover ?? false);
    setLoaded(true);
  }

  const monthName = f.monthYear(`${month}-01`);

  async function handleSave() {
    if (!categoryId) return setError('category_required');
    if (amountMinor <= 0) return setError('amount_required');
    await saveBudget({ categoryId, currency, amountMinor, month, scope, rollover });
    router.back();
  }

  async function handleDelete() {
    if (!budgetId) return;
    if (!(await confirmDestructive(t('budget.deleteTitle'), t('budget.deleteMessage')))) return;
    await deleteBudget(budgetId);
    router.back();
  }

  return (
    <>
      <RouterStack.Screen
        options={{
          title: editing ? t('budget.editTitle') : t('budget.newTitle'),
          headerRight: () => <HeaderSaveButton onPress={handleSave} />,
        }}
      />
      <FormBody>
        <PickerField
          label={t('tx.category')}
          items={(categories ?? []).map((c) => ({
            label: c.name,
            value: c.id,
            icon: c.icon,
            color: c.color,
          }))}
          value={categoryId}
          onSelect={setCategoryId}
          placeholder={t('tx.selectCategory')}
          error={error === 'category_required' ? t('errors.category_required') : null}
        />
        <MoneyInput
          testID="budget-amount"
          label={t('budget.amount')}
          valueMinor={amountMinor}
          onChangeMinor={setAmountMinor}
          currency={currency}
          autoFocus={!editing}
          error={error === 'amount_required' ? t('errors.amount_required') : null}
        />
        <Segmented<Scope>
          label={t('budget.scope')}
          options={[
            { label: t('budget.always'), value: 'always' },
            { label: t('budget.onlyMonth', { month: monthName }), value: 'month' },
          ]}
          value={scope}
          onChange={setScope}
        />
        {scope === 'always' ? (
          <SwitchField
            label={t('budget.rollover')}
            hint={t('budget.rolloverHint')}
            value={rollover}
            onChange={setRollover}
          />
        ) : (
          <Txt $variant="caption">{t('budget.onlyMonthHint')}</Txt>
        )}
        {!editing ? (
          <PickerField
            label={t('account.currency')}
            items={CURRENCY_CODES.map((c) => ({
              label: `${CURRENCY_SYMBOLS[c]} · ${c}`,
              value: c,
            }))}
            value={currency}
            onSelect={(v) => setCurrency(v as CurrencyCode)}
          />
        ) : null}
        <PrimaryButton
          title={editing ? t('tx.saveChanges') : t('budget.create')}
          onPress={handleSave}
        />
        {editing ? <DangerButton title={t('budget.delete')} onPress={handleDelete} /> : null}
      </FormBody>
    </>
  );
}
