import { useLocalSearchParams } from 'expo-router';
import { TransactionForm } from '@/forms/TransactionForm';

export default function NewTransactionRoute() {
  const { type, copyFrom } = useLocalSearchParams<{
    type?: 'INCOME' | 'EXPENSE' | 'TRANSFER';
    copyFrom?: string;
  }>();
  return <TransactionForm initialType={type ?? 'EXPENSE'} copyFromId={copyFrom} />;
}
