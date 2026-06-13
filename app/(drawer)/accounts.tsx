import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { useAccountsWithBalance } from '@/db/queries';
import type { CurrencyCode } from '@/lib/currency';
import { formatMoney } from '@/lib/money';
import { colors, radius, spacing, typography } from '@/theme';

const TYPE_LABEL: Record<string, string> = {
  WALLET: 'Carteira',
  BANK_CHECKING: 'Conta corrente',
  BANK_CREDIT: 'Cartão de crédito',
};

const TYPE_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  WALLET: 'wallet',
  BANK_CHECKING: 'business',
  BANK_CREDIT: 'card',
};

export default function AccountsScreen() {
  const data = useAccountsWithBalance();
  const empty = data.length === 0;

  return (
    <View style={styles.flex}>
      {empty ? (
        <EmptyState
          icon="card-outline"
          title="Nenhuma conta ainda"
          subtitle="Toque no + para criar carteiras, contas bancárias e cartões."
        />
      ) : (
        <FlatList
          style={styles.flex}
          contentContainerStyle={styles.content}
          data={data}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push(`/account/${item.id}`)}>
              <Card style={styles.row}>
                <View style={[styles.iconWrap, { backgroundColor: (item.color ?? colors.primary) + '22' }]}>
                  <Ionicons
                    name={(item.icon as keyof typeof Ionicons.glyphMap) ?? TYPE_ICON[item.type] ?? 'wallet'}
                    size={22}
                    color={item.color ?? colors.primary}
                  />
                </View>
                <View style={styles.body}>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={typography.caption}>
                    {TYPE_LABEL[item.type] ?? item.type} · {item.currency}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.balance,
                    { color: item.balanceMinor < 0 ? colors.expense : colors.text },
                  ]}
                >
                  {formatMoney(item.balanceMinor, item.currency as CurrencyCode)}
                </Text>
              </Card>
            </Pressable>
          )}
        />
      )}
      <Fab onPress={() => router.push('/account/new')} />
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
  balance: { fontSize: 15, fontWeight: '700', color: colors.text },
});
