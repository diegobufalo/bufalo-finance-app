import { useLocalSearchParams } from 'expo-router';
import { AssetForm } from '@/forms/AssetForm';

export default function EditAssetRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AssetForm assetId={id} />;
}
