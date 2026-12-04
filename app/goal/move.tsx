import { useLocalSearchParams } from 'expo-router';
import { GoalMovementForm } from '@/forms/GoalMovementForm';

export default function GoalMovementRoute() {
  const { id, dir } = useLocalSearchParams<{ id: string; dir: 'in' | 'out' }>();
  return <GoalMovementForm goalId={id} direction={dir === 'out' ? 'out' : 'in'} />;
}
