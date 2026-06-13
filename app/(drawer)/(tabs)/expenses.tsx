import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Fab } from '@/components/Fab';
import { TransactionList } from '@/components/TransactionList';
import { colors } from '@/theme';

export default function ExpensesScreen() {
  return (
    <View style={styles.flex}>
      <TransactionList type="EXPENSE" />
      <Fab color={colors.expense} onPress={() => router.push('/transaction/new?type=EXPENSE')} />
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1, backgroundColor: colors.background } });
