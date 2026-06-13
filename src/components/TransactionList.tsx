import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTransactionsByType } from '@/db/queries';
import type { CurrencyCode } from '@/lib/currency';
import { formatMoney } from '@/lib/money';
import { colors, radius, spacing, typography } from '@/theme';
import { EmptyState } from './EmptyState';

type Props = { type: 'INCOME' | 'EXPENSE' };

export function TransactionList({ type }: Props) {
  const { data } = useTransactionsByType(type);
  const isIncome = type === 'INCOME';
  const amountColor = isIncome ? colors.income : colors.expense;

  if (!data || data.length === 0) {
    return (
      <View style={styles.empty}>
        <EmptyState
          icon={isIncome ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'}
          title={isIncome ? 'Nenhuma entrada ainda' : 'Nenhuma saída ainda'}
          subtitle="Toque no botão + para adicionar."
        />
      </View>
    );
  }

  return (
    <FlatList
      data={data}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      showsVerticalScrollIndicator={false}
      renderItem={({ item }) => (
        <Pressable style={styles.row} onPress={() => router.push(`/transaction/${item.id}`)}>
          <View style={[styles.iconWrap, { backgroundColor: (item.categoryColor ?? colors.textSecondary) + '22' }]}>
            <Ionicons
              name={(item.categoryIcon as keyof typeof Ionicons.glyphMap) ?? 'pricetag'}
              size={20}
              color={item.categoryColor ?? colors.textSecondary}
            />
          </View>
          <View style={styles.rowBody}>
            <Text style={styles.desc} numberOfLines={1}>
              {item.description || item.categoryName || 'Sem descrição'}
            </Text>
            <Text style={typography.caption}>
              {item.categoryName ?? 'Sem categoria'} · {format(parseISO(item.occurredOn), 'dd/MM/yyyy')}
              {item.status === 'PROJECTED' ? ' · previsto' : ''}
            </Text>
          </View>
          <Text style={[styles.amount, { color: amountColor }]}>
            {isIncome ? '+' : '−'} {formatMoney(item.amountMinor, item.currency as CurrencyCode)}
          </Text>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg, gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1, gap: 2 },
  desc: { ...typography.body, fontWeight: '600' },
  amount: { fontSize: 15, fontWeight: '700' },
});
