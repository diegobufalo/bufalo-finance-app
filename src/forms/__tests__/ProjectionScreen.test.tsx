import { fireEvent, render, screen } from '@testing-library/react-native';
import ProjectionScreen from '../../../app/(drawer)/(tabs)/projection';
import { ThemeProvider } from '@/components/ThemeProvider';
import { saveBudget, setGoalMonthly } from '@/db/mutations';
import i18n from '@/i18n';

jest.mock('@/db/mutations', () => ({
  saveBudget: jest.fn(async () => 'b'),
  setGoalMonthly: jest.fn(async () => undefined),
}));

jest.mock('@/db/queries', () => {
  const input = {
    accounts: [
      { id: 'chk', currency: 'BRL', openingBalanceMinor: 1000000, type: 'BANK_CHECKING' },
      { id: 'broker', currency: 'BRL', openingBalanceMinor: 0, type: 'INVESTMENT' },
    ],
    ledger: [],
    rules: [],
    existingOccurrenceKeys: new Set(),
    today: new Date().toISOString().slice(0, 10),
    budgets: [
      {
        id: 'b-food',
        categoryId: 'food',
        currency: 'BRL',
        amountMinor: 100000,
        month: null,
        startMonth: '2000-01',
        rollover: false,
      },
    ],
    goals: [
      {
        id: 'g',
        name: 'Aposentadoria',
        accountId: 'broker',
        sourceAccountId: 'chk',
        currency: 'BRL',
        monthlyContributionMinor: 50000,
      },
    ],
  };
  return {
    useSimulationInput: () => input,
    useAssets: () => [],
    useCategoryMap: () => new Map([['food', { name: 'Mercado' }]]),
  };
});

beforeAll(async () => {
  await i18n.changeLanguage('pt-BR');
});

const text = (id: string) => String(screen.getByTestId(id).props.children);

it('mexer numa meta refaz a projeção e aplicar grava nas metas', async () => {
  await render(
    <ThemeProvider setting="light">
      <ProjectionScreen />
    </ThemeProvider>,
  );
  const before = text('sim-invested');
  expect(screen.queryByTestId('sim-diff')).toBeNull();

  await fireEvent.press(screen.getByTestId('sim-goal-g-plus'));
  expect(text('sim-invested')).not.toBe(before);
  expect(screen.getByTestId('sim-diff')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('sim-budget-food-minus'));
  await fireEvent.press(screen.getByText(i18n.t('projection.apply')));
  expect(setGoalMonthly).toHaveBeenCalledWith('g', 55000);
  expect(saveBudget).toHaveBeenCalledWith(
    expect.objectContaining({ categoryId: 'food', amountMinor: 90000, scope: 'always' }),
  );
});
