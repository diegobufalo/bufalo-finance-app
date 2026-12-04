import { useLocalSearchParams } from 'expo-router';
import { BudgetForm } from '@/forms/BudgetForm';

export default function EditBudgetRoute() {
  const { id, month } = useLocalSearchParams<{ id: string; month: string }>();
  return <BudgetForm budgetId={id} month={month} />;
}
