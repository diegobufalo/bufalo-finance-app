import { router } from 'expo-router';
import { Fab } from '@/components/Fab';
import { TransactionList } from '@/components/TransactionList';
import { Screen } from '@/components/ui';

export default function ExpensesScreen() {
  return (
    <Screen>
      <TransactionList type="EXPENSE" />
      <Fab tone="expense" onPress={() => router.push('/transaction/new?type=EXPENSE')} />
    </Screen>
  );
}
