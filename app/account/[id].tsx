import { useLocalSearchParams } from 'expo-router';
import { AccountForm } from '@/forms/AccountForm';

export default function EditAccountRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AccountForm accountId={id} />;
}
