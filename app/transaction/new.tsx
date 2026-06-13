import { useLocalSearchParams } from 'expo-router';
import { TransactionForm } from '@/forms/TransactionForm';

export default function NewTransactionRoute() {
  const { type } = useLocalSearchParams<{ type?: 'INCOME' | 'EXPENSE' | 'TRANSFER' }>();
  return <TransactionForm initialType={type ?? 'EXPENSE'} />;
}
