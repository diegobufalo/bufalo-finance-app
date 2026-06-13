import { useLocalSearchParams } from 'expo-router';
import { CategoryForm } from '@/forms/CategoryForm';

export default function NewCategoryRoute() {
  const { kind } = useLocalSearchParams<{ kind?: 'INCOME' | 'EXPENSE' }>();
  return <CategoryForm initialKind={kind ?? 'EXPENSE'} />;
}
