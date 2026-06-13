import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Fab } from '@/components/Fab';
import { TransactionList } from '@/components/TransactionList';
import { colors } from '@/theme';

export default function IncomeScreen() {
  return (
    <View style={styles.flex}>
      <TransactionList type="INCOME" />
      <Fab color={colors.income} onPress={() => router.push('/transaction/new?type=INCOME')} />
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1, backgroundColor: colors.background } });
