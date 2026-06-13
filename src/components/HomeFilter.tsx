import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  type Period,
  periodLabel,
  shiftPeriod,
  togglePeriodMode,
} from '@/lib/period';
import { colors, radius, spacing, typography } from '@/theme';

type AccountChip = { id: string; name: string; color?: string | null };

export function HomeFilter({
  accounts,
  accountId,
  onAccountChange,
  period,
  onPeriodChange,
}: {
  accounts: AccountChip[];
  accountId: string | null;
  onAccountChange: (id: string | null) => void;
  period: Period;
  onPeriodChange: (p: Period) => void;
}) {
  const isMonth = period.mode === 'month';

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <Chip label="Todas" active={accountId === null} onPress={() => onAccountChange(null)} />
        {accounts.map((a) => (
          <Chip
            key={a.id}
            label={a.name}
            color={a.color ?? colors.primary}
            active={accountId === a.id}
            onPress={() => onAccountChange(a.id)}
          />
        ))}
      </ScrollView>

      <View style={styles.periodRow}>
        <View style={styles.stepper}>
          {isMonth ? (
            <Pressable hitSlop={8} onPress={() => onPeriodChange(shiftPeriod(period, -1))}>
              <Ionicons name="chevron-back" size={20} color={colors.text} />
            </Pressable>
          ) : null}
          <Text style={styles.periodLabel}>{periodLabel(period)}</Text>
          {isMonth ? (
            <Pressable hitSlop={8} onPress={() => onPeriodChange(shiftPeriod(period, 1))}>
              <Ionicons name="chevron-forward" size={20} color={colors.text} />
            </Pressable>
          ) : null}
        </View>

        <Pressable style={styles.toggle} onPress={() => onPeriodChange(togglePeriodMode(period))}>
          <Ionicons
            name={isMonth ? 'infinite-outline' : 'calendar-outline'}
            size={14}
            color={colors.primary}
          />
          <Text style={styles.toggleText}>{isMonth ? 'Ver tudo' : 'Por mês'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Chip({
  label,
  active,
  color = colors.primary,
  onPress,
}: {
  label: string;
  active: boolean;
  color?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        active ? { backgroundColor: color, borderColor: color } : styles.chipInactive,
      ]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, paddingBottom: spacing.sm },
  chips: { gap: spacing.sm, paddingRight: spacing.lg },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 160,
  },
  chipInactive: { backgroundColor: colors.surface, borderColor: colors.border },
  chipText: { ...typography.body, fontWeight: '600', color: colors.text },
  chipTextActive: { color: colors.textInverse },

  periodRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  periodLabel: { ...typography.heading, minWidth: 140, textAlign: 'center' },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  toggleText: { ...typography.caption, color: colors.primary, fontWeight: '700' },
});
