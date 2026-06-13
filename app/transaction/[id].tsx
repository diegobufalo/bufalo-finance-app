import { useLocalSearchParams } from 'expo-router';
import { TransactionForm } from '@/forms/TransactionForm';

export default function EditTransactionRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TransactionForm transactionId={id} />;
}
