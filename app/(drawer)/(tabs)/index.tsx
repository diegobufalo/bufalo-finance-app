import { Ionicons } from '@expo/vector-icons';
import { format, isBefore, parseISO, startOfDay } from 'date-fns';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card } from '@/components/Card';
import { Fab } from '@/components/Fab';
import { HomeFilter } from '@/components/HomeFilter';
import { Screen } from '@/components/Screen';
import { confirmTransaction } from '@/db/mutations';
import {
  useAccountsWithBalance,
  useConfirmedFlows,
  useProjectedTransactions,
} from '@/db/queries';
import { totalsByCurrency } from '@/lib/balance';
import type { CurrencyCode } from '@/lib/currency';
import { formatMoney } from '@/lib/money';
import { initialPeriod, isInPeriod, type Period } from '@/lib/period';
import { colors, radius, spacing, typography } from '@/theme';

export default function HomeScreen() {
  const accounts = useAccountsWithBalance();
  const { data: flows } = useConfirmedFlows();
  const { data: projected } = useProjectedTransactions();

  const [accountId, setAccountId] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>(initialPeriod());

  // Saldo atual por moeda (apenas a conta selecionada, ou todas).
  const balances = useMemo(() => {
    const scope = accountId ? accounts.filter((a) => a.id === accountId) : accounts;
    return totalsByCurrency(scope);
  }, [accounts, accountId]);

  // Entradas/saídas por moeda dentro do período e conta selecionados.
  const flowsByCurrency = useMemo(() => {
    const map = new Map<CurrencyCode, { income: number; expense: number }>();
    for (const f of flows ?? []) {
      if (accountId && f.accountId !== accountId) continue;
      if (!isInPeriod(f.occurredOn, period)) continue;
      const cur = f.currency as CurrencyCode;
      const t = map.get(cur) ?? { income: 0, expense: 0 };
      if (f.type === 'INCOME') t.income += f.amountMinor;
      else if (f.type === 'EXPENSE') t.expense += f.amountMinor;
      map.set(cur, t);
    }
    return map;
  }, [flows, accountId, period]);

  const boletos = useMemo(
    () => (projected ?? []).filter((p) => !accountId || p.accountId === accountId),
    [projected, accountId],
  );

  const today = startOfDay(new Date());

  return (
    <View style={styles.flex}>
      <Screen scroll contentStyle={styles.content}>
        <HomeFilter
          accounts={accounts}
          accountId={accountId}
          onAccountChange={setAccountId}
          period={period}
          onPeriodChange={setPeriod}
        />

        {balances.map(({ currency, balanceMinor }) => {
          const f = flowsByCurrency.get(currency) ?? { income: 0, expense: 0 };
          const result = f.income - f.expense;
          return (
            <Card key={currency} style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>Saldo atual · {currency}</Text>
              <Text
                style={[
                  styles.balanceValue,
                  { color: balanceMinor >= 0 ? colors.income : colors.expense },
                ]}
              >
                {formatMoney(balanceMinor, currency)}
              </Text>
              <View style={styles.row}>
                <Summary label="Entradas" value={formatMoney(f.income, currency)} icon="arrow-down-circle" color={colors.income} />
                <Summary label="Saídas" value={formatMoney(f.expense, currency)} icon="arrow-up-circle" color={colors.expense} />
              </View>
              <View style={styles.resultRow}>
                <Text style={typography.caption}>Resultado do período</Text>
                <Text style={[styles.resultValue, { color: result >= 0 ? colors.income : colors.expense }]}>
                  {result >= 0 ? '+' : '−'} {formatMoney(Math.abs(result), currency)}
                </Text>
              </View>
            </Card>
          );
        })}

        {boletos.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Próximos vencimentos</Text>
            {boletos.map((p) => {
              const due = parseISO(p.occurredOn);
              const overdue = isBefore(due, today);
              return (
                <Card key={p.id} style={styles.boletoRow}>
                  <View
                    style={[
                      styles.boletoIcon,
                      { backgroundColor: (p.categoryColor ?? colors.warning) + '22' },
                    ]}
                  >
                    <Ionicons
                      name={(p.categoryIcon as keyof typeof Ionicons.glyphMap) ?? 'receipt'}
                      size={20}
                      color={p.categoryColor ?? colors.warning}
                    />
                  </View>
                  <Pressable style={styles.boletoBody} onPress={() => router.push(`/transaction/${p.id}`)}>
                    <Text style={styles.boletoDesc} numberOfLines={1}>
                      {p.description || p.categoryName || 'Lançamento previsto'}
                    </Text>
                    <Text style={[typography.caption, overdue && styles.overdue]}>
                      {overdue ? 'Vencido em ' : 'Vence em '}
                      {format(due, 'dd/MM/yyyy')}
                    </Text>
                  </Pressable>
                  <View style={styles.boletoRight}>
                    <Text style={styles.boletoAmount}>
                      {formatMoney(p.amountMinor, p.currency as CurrencyCode)}
                    </Text>
                    <Pressable style={styles.payBtn} onPress={() => confirmTransaction(p.id)}>
                      <Ionicons name="checkmark" size={14} color={colors.income} />
                      <Text style={styles.payText}>Pagar</Text>
                    </Pressable>
                  </View>
                </Card>
              );
            })}
          </View>
        ) : null}
      </Screen>
      <Fab onPress={() => router.push('/transaction/new')} />
    </View>
  );
}

function Summary({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
}) {
  return (
    <View style={styles.summaryItem}>
      <Ionicons name={icon} size={18} color={color} />
      <View>
        <Text style={typography.caption}>{label}</Text>
        <Text style={[styles.summaryValue, { color }]}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 96 },
  balanceCard: { gap: spacing.sm },
  balanceLabel: { ...typography.label },
  balanceValue: { ...typography.amount },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    gap: spacing.md,
  },
  summaryItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  summaryValue: { fontSize: 15, fontWeight: '600' },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.md,
    marginTop: spacing.xs,
  },
  resultValue: { fontSize: 15, fontWeight: '700' },

  section: { gap: spacing.sm, marginTop: spacing.sm },
  sectionTitle: { ...typography.label, textTransform: 'uppercase' },
  boletoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  boletoIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boletoBody: { flex: 1, gap: 2 },
  boletoDesc: { ...typography.body, fontWeight: '600' },
  overdue: { color: colors.expense, fontWeight: '600' },
  boletoRight: { alignItems: 'flex-end', gap: spacing.xs },
  boletoAmount: { fontSize: 15, fontWeight: '700', color: colors.text },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.income,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  payText: { ...typography.caption, color: colors.income, fontWeight: '700' },
});
