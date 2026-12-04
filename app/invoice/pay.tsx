import { useLocalSearchParams } from 'expo-router';
import { InvoicePaymentForm } from '@/forms/InvoicePaymentForm';

export default function PayInvoiceRoute() {
  const { cardId, month } = useLocalSearchParams<{ cardId: string; month: string }>();
  return <InvoicePaymentForm cardId={cardId} month={month} />;
}
