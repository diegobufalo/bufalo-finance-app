import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { type ReactNode, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import type { CurrencyCode } from '@/lib/currency';
import { formatAmount } from '@/lib/money';
import { colors, radius, spacing, typography } from '@/theme';

// ===== Field (label + conteúdo) =====
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

// ===== TextField =====
export function TextField({
  label,
  hint,
  ...props
}: { label: string; hint?: string } & TextInputProps) {
  return (
    <Field label={label} hint={hint}>
      <TextInput
        placeholderTextColor={colors.textSecondary}
        style={styles.input}
        {...props}
      />
    </Field>
  );
}

// ===== MoneyInput (estilo calculadora: dígitos viram centavos) =====
export function MoneyInput({
  label,
  valueMinor,
  onChangeMinor,
  currency,
}: {
  label: string;
  valueMinor: number;
  onChangeMinor: (minor: number) => void;
  currency: CurrencyCode;
}) {
  return (
    <Field label={label}>
      <View style={styles.moneyWrap}>
        <Text style={styles.moneyCurrency}>{currency}</Text>
        <TextInput
          value={formatAmount(valueMinor, currency)}
          onChangeText={(t) => {
            const digits = t.replace(/\D/g, '');
            onChangeMinor(digits ? Number.parseInt(digits, 10) : 0);
          }}
          keyboardType="number-pad"
          style={styles.moneyInput}
          selectionColor={colors.primary}
        />
      </View>
    </Field>
  );
}

// ===== Segmented (escolha entre poucas opções) =====
export type SegOption<T extends string> = { label: string; value: T; color?: string };

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label?: string;
  options: SegOption<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  const content = (
    <View style={styles.segment}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={[
              styles.segmentItem,
              active && { backgroundColor: opt.color ?? colors.primary },
            ]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  return label ? <Field label={label}>{content}</Field> : content;
}

// ===== PickerField (abre modal com lista de opções) =====
export type PickerItem = {
  label: string;
  value: string;
  color?: string | null;
  icon?: string | null;
};

export function PickerField({
  label,
  items,
  value,
  onSelect,
  placeholder = 'Selecionar',
}: {
  label: string;
  items: PickerItem[];
  value: string | null | undefined;
  onSelect: (value: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = items.find((i) => i.value === value);

  return (
    <Field label={label}>
      <Pressable style={styles.control} onPress={() => setOpen(true)}>
        <View style={styles.pickerValue}>
          {selected?.icon ? (
            <Ionicons
              name={selected.icon as keyof typeof Ionicons.glyphMap}
              size={18}
              color={selected.color ?? colors.text}
            />
          ) : null}
          <Text style={selected ? typography.body : styles.placeholder}>
            {selected?.label ?? placeholder}
          </Text>
        </View>
        <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>{label}</Text>
            <ScrollView style={styles.sheetList}>
              {items.length === 0 ? (
                <Text style={styles.emptyOption}>Nenhuma opção disponível</Text>
              ) : (
                items.map((item) => {
                  const active = item.value === value;
                  return (
                    <Pressable
                      key={item.value}
                      style={styles.option}
                      onPress={() => {
                        onSelect(item.value);
                        setOpen(false);
                      }}
                    >
                      {item.icon ? (
                        <View
                          style={[
                            styles.optionIcon,
                            { backgroundColor: (item.color ?? colors.textSecondary) + '22' },
                          ]}
                        >
                          <Ionicons
                            name={item.icon as keyof typeof Ionicons.glyphMap}
                            size={18}
                            color={item.color ?? colors.textSecondary}
                          />
                        </View>
                      ) : null}
                      <Text style={[typography.body, styles.optionLabel]}>{item.label}</Text>
                      {active ? (
                        <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                      ) : null}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </Field>
  );
}

// ===== DateField =====
export function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Date;
  onChange: (d: Date) => void;
}) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label}>
      <Pressable style={styles.control} onPress={() => setShow(true)}>
        <Text style={typography.body}>
          {format(value, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
        </Text>
        <Ionicons name="calendar-outline" size={18} color={colors.textSecondary} />
      </Pressable>
      {show ? (
        <DateTimePicker
          value={value}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_, d) => {
            setShow(Platform.OS === 'ios');
            if (d) onChange(d);
          }}
        />
      ) : null}
    </Field>
  );
}

// ===== ColorPicker =====
export const PRESET_COLORS = [
  '#ED4956', '#F58529', '#FEDA77', '#2EA043', '#00B5AD',
  '#0095F6', '#515BD4', '#8134AF', '#DD2A7B', '#8E8E8E',
];

export function ColorPicker({
  value,
  onChange,
}: {
  value: string | null | undefined;
  onChange: (c: string) => void;
}) {
  return (
    <Field label="Cor">
      <View style={styles.swatchRow}>
        {PRESET_COLORS.map((c) => (
          <Pressable key={c} onPress={() => onChange(c)} style={[styles.swatch, { backgroundColor: c }]}>
            {value === c ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
          </Pressable>
        ))}
      </View>
    </Field>
  );
}

// ===== IconPicker =====
export const PRESET_ICONS: (keyof typeof Ionicons.glyphMap)[] = [
  'cash', 'card', 'wallet', 'home', 'cart', 'fast-food', 'car', 'bus',
  'medkit', 'school', 'game-controller', 'gift', 'airplane', 'shirt',
  'paw', 'fitness', 'receipt', 'phone-portrait', 'wifi', 'flash',
  'water', 'trending-up', 'briefcase', 'heart',
];

export function IconPicker({
  value,
  color,
  onChange,
}: {
  value: string | null | undefined;
  color?: string | null;
  onChange: (icon: string) => void;
}) {
  return (
    <Field label="Ícone">
      <View style={styles.iconGrid}>
        {PRESET_ICONS.map((ic) => {
          const active = value === ic;
          return (
            <Pressable
              key={ic}
              onPress={() => onChange(ic)}
              style={[
                styles.iconCell,
                active && { borderColor: color ?? colors.primary, borderWidth: 2 },
              ]}
            >
              <Ionicons name={ic} size={22} color={active ? color ?? colors.primary : colors.text} />
            </Pressable>
          );
        })}
      </View>
    </Field>
  );
}

// ===== Buttons =====
export function PrimaryButton({
  title,
  onPress,
  disabled,
  color = colors.primary,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.btn, { backgroundColor: color }, disabled && styles.btnDisabled]}
    >
      <Text style={styles.btnText}>{title}</Text>
    </Pressable>
  );
}

export function DangerButton({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.dangerBtn}>
      <Ionicons name="trash-outline" size={18} color={colors.expense} />
      <Text style={styles.dangerText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  fieldLabel: { ...typography.label, textTransform: 'uppercase' },
  hint: { ...typography.caption },
  // TextInput (campo de texto)
  input: {
    minHeight: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.card,
  },
  // Container clicável (PickerField, DateField) — apenas ViewStyle
  control: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.card,
  },
  pickerValue: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  placeholder: { ...typography.body, color: colors.textSecondary },

  moneyWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
  },
  moneyCurrency: { ...typography.label, color: colors.textSecondary },
  moneyInput: { flex: 1, ...typography.amount, paddingVertical: spacing.md, textAlign: 'right' },

  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  segmentText: { ...typography.body, fontWeight: '600', color: colors.textSecondary },
  segmentTextActive: { color: colors.textInverse },

  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    paddingTop: spacing.sm,
    maxHeight: '70%',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  sheetTitle: { ...typography.heading, marginBottom: spacing.sm },
  sheetList: { flexGrow: 0 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
  },
  optionIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: { flex: 1 },
  emptyOption: { ...typography.caption, paddingVertical: spacing.lg, textAlign: 'center' },

  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  iconCell: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },

  btn: {
    height: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.4 },
  btnText: { ...typography.body, color: colors.textInverse, fontWeight: '700', fontSize: 16 },
  dangerBtn: {
    flexDirection: 'row',
    gap: spacing.sm,
    height: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: { ...typography.body, color: colors.expense, fontWeight: '600' },
});
