import { useLocalSearchParams } from 'expo-router';
import type { Frequency } from '@/domain/recurrence';
import { RecurrenceForm } from '@/forms/RecurrenceForm';

export default function NewRecurrenceRoute() {
  const p = useLocalSearchParams<{
    account?: string;
    category?: string;
    amount?: string;
    description?: string;
    frequency?: Frequency;
    start?: string;
  }>();
  return (
    <RecurrenceForm
      prefill={{
        accountId: p.account,
        categoryId: p.category,
        amountMinor: p.amount ? Number.parseInt(p.amount, 10) || undefined : undefined,
        description: p.description,
        frequency: p.frequency,
        startDate: p.start,
      }}
    />
  );
}
