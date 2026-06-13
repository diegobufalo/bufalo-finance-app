import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { CURRENCY_LIST } from '@/lib/currency';
import { colors, spacing, typography } from '@/theme';

export default function SettingsScreen() {
  return (
    <Screen scroll>
      <Card style={styles.card}>
        <Text style={typography.label}>MOEDA PADRÃO</Text>
        {CURRENCY_LIST.map((c) => (
          <View key={c.code} style={styles.row}>
            <Text style={styles.symbol}>{c.symbol}</Text>
            <Text style={styles.rowText}>
              {c.label} ({c.code})
            </Text>
            {c.code === 'BRL' ? (
              <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
            ) : null}
          </View>
        ))}
      </Card>

      <Card style={styles.card}>
        <Text style={typography.label}>SOBRE</Text>
        <View style={styles.row}>
          <Text style={styles.rowText}>Versão</Text>
          <Text style={typography.caption}>
            {Constants.expoConfig?.version ?? '1.0.0'}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowText}>Armazenamento</Text>
          <Text style={typography.caption}>Local (offline)</Text>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  symbol: { width: 28, ...typography.body, fontWeight: '700' },
  rowText: { ...typography.body, flex: 1 },
});
