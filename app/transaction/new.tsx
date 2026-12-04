import { useLocalSearchParams } from 'expo-router';
import { TransactionForm } from '@/forms/TransactionForm';

export default function NewTransactionRoute() {
  const { type, copyFrom, from, to, amount } = useLocalSearchParams<{
    type?: 'INCOME' | 'EXPENSE' | 'TRANSFER';
    copyFrom?: string;
    from?: string;
    to?: string;
    amount?: string;
  }>();
  const amountMinor = amount ? Number.parseInt(amount, 10) || undefined : undefined;
  return (
    <TransactionForm
      initialType={type ?? 'EXPENSE'}
      copyFromId={copyFrom}
      prefill={{ accountId: from, transferAccountId: to, amountMinor }}
    />
  );
}
