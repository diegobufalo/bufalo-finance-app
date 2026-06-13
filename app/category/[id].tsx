import { useLocalSearchParams } from 'expo-router';
import { CategoryForm } from '@/forms/CategoryForm';

export default function EditCategoryRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CategoryForm categoryId={id} />;
}
