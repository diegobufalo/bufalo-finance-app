import { useLocalSearchParams } from 'expo-router';
import { TransactionForm } from '@/forms/TransactionForm';

export default function OccurrenceRoute() {
  const { ruleId, date } = useLocalSearchParams<{ ruleId: string; date: string }>();
  return <TransactionForm occurrence={{ ruleId, date }} />;
}
