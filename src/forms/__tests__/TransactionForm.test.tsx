import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/components/ThemeProvider';
import { createTransaction } from '@/db/mutations';
import i18n from '@/i18n';
import { TransactionForm } from '../TransactionForm';

jest.mock('@/lib/sentry', () => ({ captureError: jest.fn() }));
let mockUuid = 0;
jest.mock('@/lib/uuid', () => ({ uuid: () => `id-${++mockUuid}` }));

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: () => mockBack() },
  Stack: { Screen: () => null },
}));

jest.mock('@/db/mutations', () => ({
  createTransaction: jest.fn(async () => 'tx-1'),
  createInstallments: jest.fn(),
  updateTransaction: jest.fn(),
  deleteTransaction: jest.fn(),
  editOccurrence: jest.fn(),
  deleteOccurrence: jest.fn(),
}));

jest.mock('@/db/queries', () => {
  const accounts = [
    { id: 'acc-brl', name: 'Carteira', currency: 'BRL', icon: 'wallet', color: '#1F8A6E' },
    { id: 'acc-usd', name: 'Conta US', currency: 'USD', icon: 'card', color: '#3B7DD8' },
  ];
  const categories = [
    { id: 'cat-food', name: 'Alimentação', kind: 'EXPENSE', icon: null, color: null },
    { id: 'cat-home', name: 'Casa', kind: 'EXPENSE', icon: null, color: null },
  ];
  const settings = {
    lastAccountId: 'acc-brl',
    lastExpenseCategoryId: 'cat-food',
    lastIncomeCategoryId: null,
  };
  return {
    useTransaction: () => ({ data: undefined }),
    useTransactionSplits: () => ({ data: [], updatedAt: undefined }),
    useAssets: () => [],
    useAssetHistory: () => [],
    useRecurrence: () => ({ data: undefined }),
    useAccounts: () => ({ data: accounts }),
    useCategories: () => ({ data: categories }),
    useSettings: () => settings,
  };
});

// O seletor de data nativo vira um componente que guarda o callback para o teste disparar.
let mockPickDate: ((d: Date) => void) | null = null;
jest.mock('@react-native-community/datetimepicker', () => {
  return function MockPicker({ onChange }: { onChange: (e: unknown, d?: Date) => void }) {
    mockPickDate = (d) => onChange({}, d);
    return null;
  };
});

async function renderForm() {
  await render(
    <ThemeProvider setting="light">
      <TransactionForm initialType="EXPENSE" />
    </ThemeProvider>,
  );
}

beforeAll(async () => {
  await i18n.changeLanguage('pt-BR');
});

beforeEach(() => {
  jest.clearAllMocks();
  mockPickDate = null;
});

it('não salva sem valor e mostra o erro', async () => {
  await renderForm();
  await fireEvent.press(screen.getByTestId('save'));
  expect(createTransaction).not.toHaveBeenCalled();
  expect(screen.getByText(i18n.t('errors.amount_required'))).toBeTruthy();
});

it('salva com a última conta e categoria lembradas', async () => {
  await renderForm();
  await fireEvent.changeText(screen.getByTestId('amount'), '1234');
  await fireEvent.press(screen.getByTestId('save'));
  expect(createTransaction).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'EXPENSE',
      accountId: 'acc-brl',
      categoryId: 'cat-food',
      amountMinor: 1234,
      currency: 'BRL',
      status: 'CONFIRMED',
    }),
  );
  expect(mockBack).toHaveBeenCalled();
});

it('data futura marca o lançamento como previsto', async () => {
  await renderForm();
  expect(screen.getByTestId('projected').props.value).toBe(false);
  await fireEvent.press(screen.getByLabelText(new RegExp(`^${i18n.t('tx.date')}:`)));
  await act(async () => mockPickDate!(new Date(2099, 0, 15)));
  expect(screen.getByTestId('projected').props.value).toBe(true);

  await fireEvent.changeText(screen.getByTestId('amount'), '500');
  await fireEvent.press(screen.getByTestId('save'));
  expect(createTransaction).toHaveBeenCalledWith(
    expect.objectContaining({ occurredOn: '2099-01-15', status: 'PROJECTED' }),
  );
});

it('divide o valor entre categorias; a primeira fica com o restante', async () => {
  await renderForm();
  await fireEvent.changeText(screen.getByTestId('amount'), '1000');
  await fireEvent.press(screen.getByText(i18n.t('tx.split')));
  await fireEvent.press(
    screen.getByLabelText(`${i18n.t('tx.splitPart', { n: 2 })}: ${i18n.t('tx.selectCategory')}`),
  );
  await fireEvent.press(screen.getByText('Casa'));
  await fireEvent.changeText(screen.getByTestId('split-amount-1'), '300');
  expect(screen.getByTestId('split-first').props.children).toMatch(/7,00/);

  await fireEvent.press(screen.getByTestId('save'));
  expect(createTransaction).toHaveBeenCalledWith(
    expect.objectContaining({
      amountMinor: 1000,
      splits: [
        { categoryId: 'cat-food', amountMinor: 700 },
        { categoryId: 'cat-home', amountMinor: 300 },
      ],
    }),
  );
});

it('não salva divisão com parte sem valor', async () => {
  await renderForm();
  await fireEvent.changeText(screen.getByTestId('amount'), '1000');
  await fireEvent.press(screen.getByText(i18n.t('tx.split')));
  await fireEvent.press(screen.getByTestId('save'));
  expect(createTransaction).not.toHaveBeenCalled();
  expect(screen.getByText(i18n.t('errors.split_category_required'))).toBeTruthy();
});
