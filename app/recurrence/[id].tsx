import { useLocalSearchParams } from 'expo-router';
import { RecurrenceForm } from '@/forms/RecurrenceForm';

export default function EditRecurrenceRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecurrenceForm recurrenceId={id} />;
}
