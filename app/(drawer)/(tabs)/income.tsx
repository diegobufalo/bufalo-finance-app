import { router } from 'expo-router';
import { Fab } from '@/components/Fab';
import { TransactionList } from '@/components/TransactionList';
import { Screen } from '@/components/ui';

export default function IncomeScreen() {
  return (
    <Screen>
      <TransactionList type="INCOME" />
      <Fab tone="income" onPress={() => router.push('/transaction/new?type=INCOME')} />
    </Screen>
  );
}
