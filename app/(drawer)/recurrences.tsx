import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { useRecurrences } from '@/db/queries';
import type { CurrencyCode } from '@/lib/currency';
import { formatMoney } from '@/lib/money';
import { colors, radius, spacing, typography } from '@/theme';

const FREQ_LABEL: Record<string, string> = {
  DAILY: 'dia',
  WEEKLY: 'semana',
  MONTHLY: 'mês',
  YEARLY: 'ano',
};

function frequencyText(frequency: string, interval: number): string {
  const unit = FREQ_LABEL[frequency] ?? frequency;
  return interval <= 1 ? `A cada ${unit}` : `A cada ${interval} ${unit}s`;
}

export default function RecurrencesScreen() {
  const { data } = useRecurrences();
  const empty = !data || data.length === 0;

  return (
    <View style={styles.flex}>
      {empty ? (
        <EmptyState
          icon="repeat"
          title="Nenhuma recorrência"
          subtitle="Toque no + para automatizar entradas e saídas que se repetem (salário, aluguel, assinaturas)."
        />
      ) : (
        <FlatList
          style={styles.flex}
          contentContainerStyle={styles.content}
          data={data}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => {
            const isIncome = item.type === 'INCOME';
            return (
              <Pressable onPress={() => router.push(`/recurrence/${item.id}`)}>
                <Card style={styles.row}>
                  <View
                    style={[
                      styles.iconWrap,
                      { backgroundColor: (item.categoryColor ?? colors.textSecondary) + '22' },
                    ]}
                  >
                    <Ionicons
                      name={(item.categoryIcon as keyof typeof Ionicons.glyphMap) ?? 'repeat'}
                      size={20}
                      color={item.categoryColor ?? colors.textSecondary}
                    />
                  </View>
                  <View style={styles.body}>
                    <Text style={styles.name} numberOfLines={1}>
                      {item.description || item.categoryName || 'Recorrência'}
                    </Text>
                    <Text style={typography.caption}>
                      {frequencyText(item.frequency, item.intervalCount)} · {item.accountName ?? '—'}
                      {item.active ? '' : ' · pausada'}
                    </Text>
                  </View>
                  <Text style={[styles.amount, { color: isIncome ? colors.income : colors.expense }]}>
                    {isIncome ? '+' : '−'} {formatMoney(item.amountMinor, item.currency as CurrencyCode)}
                  </Text>
                </Card>
              </Pressable>
            );
          }}
        />
      )}
      <Fab icon="repeat" onPress={() => router.push('/recurrence/new')} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 2 },
  name: { ...typography.body, fontWeight: '600' },
  amount: { fontSize: 15, fontWeight: '700' },
});
