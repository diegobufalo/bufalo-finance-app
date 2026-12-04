import { useLocalSearchParams } from 'expo-router';
import { BudgetForm } from '@/forms/BudgetForm';

export default function NewBudgetRoute() {
  const { month } = useLocalSearchParams<{ month: string }>();
  return <BudgetForm month={month} />;
}
