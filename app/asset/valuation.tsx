import { useLocalSearchParams } from 'expo-router';
import { ValuationForm } from '@/forms/ValuationForm';

export default function ValuationRoute() {
  const { assetId } = useLocalSearchParams<{ assetId: string }>();
  return <ValuationForm assetId={assetId} />;
}
