import { useLocalSearchParams } from 'expo-router';
import { GoalForm } from '@/forms/GoalForm';

export default function EditGoalRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GoalForm goalId={id} />;
}
