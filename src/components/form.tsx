import DateTimePicker from '@react-native-community/datetimepicker';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Platform, StyleSheet, type TextInputProps } from 'react-native';
import { styled } from 'styled-components/native';
import { type ISODate, fromISODate, toISODate } from '@/domain/dates';
import { digitsToMinor, formatAmount } from '@/domain/money';
import { useFormat } from '@/i18n';
import { PRESET_COLORS, tint } from '@/theme';
import { DialogHost } from './DialogHost';
import { useAppTheme } from './ThemeProvider';
import { Icon, type IconName, IconCircle, Row, Stack, Txt } from './ui';

const FieldWrap = styled.View`
  gap: ${(p) => p.theme.spacing.sm}px;
`;

export function Field({
  label,
  children,
  hint,
  error,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  error?: string | null;
}) {
  return (
    <FieldWrap>
      <Txt $variant="label" $upper>
        {label}
      </Txt>
      {children}
      {hint ? <Txt $variant="caption">{hint}</Txt> : null}
      {error ? (
        <Txt $variant="caption" $tone="expense" accessibilityLiveRegion="polite">
          {error}
        </Txt>
      ) : null}
    </FieldWrap>
  );
}

const Input = styled.TextInput`
  min-height: 48px;
  border-width: ${StyleSheet.hairlineWidth}px;
  border-color: ${(p) => p.theme.colors.border};
  border-radius: ${(p) => p.theme.radius.md}px;
  padding: 0 ${(p) => p.theme.spacing.md}px;
  font-size: ${(p) => p.theme.fontSize.body}px;
  color: ${(p) => p.theme.colors.text};
  background-color: ${(p) => p.theme.colors.card};
`;

export function TextField({
  label,
  hint,
  error,
  ...props
}: { label: string; hint?: string; error?: string | null } & TextInputProps) {
  const theme = useAppTheme();
  return (
    <Field label={label} hint={hint} error={error}>
      <Input
        placeholderTextColor={theme.colors.textSecondary}
        accessibilityLabel={label}
        {...props}
      />
    </Field>
  );
}

const MoneyWrap = styled.View`
  flex-direction: row;
  align-items: center;
  gap: ${(p) => p.theme.spacing.sm}px;
  border-width: ${StyleSheet.hairlineWidth}px;
  border-color: ${(p) => p.theme.colors.border};
  border-radius: ${(p) => p.theme.radius.md}px;
  padding: 0 ${(p) => p.theme.spacing.md}px;
  background-color: ${(p) => p.theme.colors.surface};
`;

const MoneyText = styled.TextInput`
  flex: 1;
  font-size: ${(p) => p.theme.fontSize.amount}px;
  font-weight: 700;
  color: ${(p) => p.theme.colors.text};
  padding: ${(p) => p.theme.spacing.md}px 0;
  text-align: right;
`;

/** Campo de valor estilo maquininha: cada dígito entra pela direita. */
export function MoneyInput({
  label,
  valueMinor,
  onChangeMinor,
  currency,
  error,
  autoFocus,
  testID,
}: {
  label: string;
  valueMinor: number;
  onChangeMinor: (minor: number) => void;
  currency: string;
  error?: string | null;
  autoFocus?: boolean;
  testID?: string;
}) {
  const theme = useAppTheme();
  const { lang } = useFormat();
  return (
    <Field label={label} error={error}>
      <MoneyWrap>
        <Txt $variant="label">{currency}</Txt>
        <MoneyText
          testID={testID}
          value={formatAmount(valueMinor, lang)}
          onChangeText={(t) => onChangeMinor(digitsToMinor(t))}
          keyboardType="number-pad"
          selectionColor={theme.colors.primary}
          autoFocus={autoFocus}
          accessibilityLabel={`${label} ${currency}`}
        />
      </MoneyWrap>
    </Field>
  );
}

const SegWrap = styled.View`
  flex-direction: row;
  background-color: ${(p) => p.theme.colors.surface};
  border-radius: ${(p) => p.theme.radius.md}px;
  padding: ${(p) => p.theme.spacing.xs}px;
  gap: ${(p) => p.theme.spacing.xs}px;
`;

const SegItem = styled.Pressable<{ $bg?: string }>`
  flex: 1;
  align-items: center;
  padding: ${(p) => p.theme.spacing.sm}px 0;
  border-radius: ${(p) => p.theme.radius.sm}px;
  background-color: ${(p) => p.$bg ?? 'transparent'};
`;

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
  const theme = useAppTheme();
  const content = (
    <SegWrap accessibilityRole="tablist">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <SegItem
            key={opt.value}
            onPress={() => onChange(opt.value)}
            $bg={active ? (opt.color ?? theme.colors.primary) : undefined}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Txt $bold $tone={active ? 'textInverse' : 'textSecondary'} numberOfLines={1}>
              {opt.label}
            </Txt>
          </SegItem>
        );
      })}
    </SegWrap>
  );
  return label ? <Field label={label}>{content}</Field> : content;
}

const Control = styled.Pressable`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  min-height: 48px;
  border-width: ${StyleSheet.hairlineWidth}px;
  border-color: ${(p) => p.theme.colors.border};
  border-radius: ${(p) => p.theme.radius.md}px;
  padding: 0 ${(p) => p.theme.spacing.md}px;
  background-color: ${(p) => p.theme.colors.card};
`;

export const Backdrop = styled.Pressable`
  flex: 1;
  background-color: ${(p) => p.theme.colors.overlay};
  justify-content: flex-end;
`;

export const Sheet = styled.Pressable`
  background-color: ${(p) => p.theme.colors.background};
  border-top-left-radius: ${(p) => p.theme.radius.lg}px;
  border-top-right-radius: ${(p) => p.theme.radius.lg}px;
  padding: ${(p) => p.theme.spacing.sm}px ${(p) => p.theme.spacing.lg}px
    ${(p) => p.theme.spacing.xl}px;
  max-height: 70%;
`;

export const Handle = styled.View`
  align-self: center;
  width: 36px;
  height: 4px;
  border-radius: 2px;
  background-color: ${(p) => p.theme.colors.border};
  margin-bottom: ${(p) => p.theme.spacing.md}px;
`;

export const OptionRow = styled.Pressable`
  flex-direction: row;
  align-items: center;
  gap: ${(p) => p.theme.spacing.md}px;
  padding: ${(p) => p.theme.spacing.md}px 0;
  border-bottom-width: ${StyleSheet.hairlineWidth}px;
  border-bottom-color: ${(p) => p.theme.colors.borderLight};
`;

export const SheetList = styled.ScrollView`
  flex-grow: 0;
`;

export type PickerItem = {
  label: string;
  value: string;
  color?: string | null;
  icon?: string | null;
};

/** Campo que abre uma lista de opções numa folha inferior. */
export function PickerField({
  label,
  items,
  value,
  onSelect,
  placeholder,
  hint,
  error,
}: {
  label: string;
  items: PickerItem[];
  value: string | null | undefined;
  onSelect: (value: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const selected = items.find((i) => i.value === value);

  return (
    <Field label={label} hint={hint} error={error}>
      <Control
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder ?? t('common.select')}`}
      >
        <Row $gap={8} style={{ flex: 1 }}>
          {selected?.icon ? (
            <Icon name={selected.icon as IconName} size={18} color={selected.color} />
          ) : null}
          <Txt $tone={selected ? 'text' : 'textSecondary'} numberOfLines={1}>
            {selected?.label ?? placeholder ?? t('common.select')}
          </Txt>
        </Row>
        <Icon name="chevron-down" size={18} tone="textSecondary" />
      </Control>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Backdrop onPress={() => setOpen(false)}>
          <Sheet onPress={(e) => e.stopPropagation()}>
            <Handle />
            <Txt $variant="heading">{label}</Txt>
            <SheetList>
              {items.length === 0 ? (
                <Txt $variant="caption" $align="center" style={{ paddingVertical: 16 }}>
                  {t('common.noOptions')}
                </Txt>
              ) : (
                items.map((item) => (
                  <OptionRow
                    key={item.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: item.value === value }}
                    onPress={() => {
                      onSelect(item.value);
                      setOpen(false);
                    }}
                  >
                    {item.icon ? (
                      <IconCircle name={item.icon} color={item.color} size={34} />
                    ) : null}
                    <Txt $flex>{item.label}</Txt>
                    {item.value === value ? <Icon name="checkmark-circle" tone="primary" /> : null}
                  </OptionRow>
                ))
              )}
            </SheetList>
          </Sheet>
        </Backdrop>
      </Modal>
    </Field>
  );
}

export function DateField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: ISODate;
  onChange: (d: ISODate) => void;
  error?: string | null;
}) {
  const [show, setShow] = useState(false);
  const f = useFormat();
  return (
    <Field label={label} error={error}>
      <Control
        onPress={() => setShow(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${f.longDate(value)}`}
      >
        <Txt>{f.longDate(value)}</Txt>
        <Icon name="calendar-outline" size={18} tone="textSecondary" />
      </Control>
      {show ? (
        <DateTimePicker
          value={fromISODate(value)}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_, d) => {
            setShow(Platform.OS === 'ios');
            if (d) onChange(toISODate(d));
          }}
        />
      ) : null}
    </Field>
  );
}

const SwitchRow = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: ${(p) => p.theme.spacing.md}px;
`;

const NativeSwitch = styled.Switch``;

export function SwitchField({
  label,
  hint,
  value,
  onChange,
  tone = 'primary',
  testID,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  tone?: 'primary' | 'warning';
  testID?: string;
}) {
  const theme = useAppTheme();
  return (
    <SwitchRow>
      <Stack $flex>
        <Txt>{label}</Txt>
        {hint ? <Txt $variant="caption">{hint}</Txt> : null}
      </Stack>
      <NativeSwitch
        testID={testID}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: theme.colors[tone], false: theme.colors.border }}
        accessibilityLabel={label}
      />
    </SwitchRow>
  );
}

const Swatch = styled.Pressable<{ $bg: string }>`
  width: 36px;
  height: 36px;
  border-radius: 18px;
  align-items: center;
  justify-content: center;
  background-color: ${(p) => p.$bg};
`;

export function ColorPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (c: string) => void;
}) {
  return (
    <Field label={label}>
      <Row $wrap>
        {PRESET_COLORS.map((c) => (
          <Swatch
            key={c}
            $bg={c}
            onPress={() => onChange(c)}
            accessibilityRole="button"
            accessibilityState={{ selected: value === c }}
            accessibilityLabel={c}
          >
            {value === c ? <Icon name="checkmark" size={16} color="#FFFFFF" /> : null}
          </Swatch>
        ))}
      </Row>
    </Field>
  );
}

export const PRESET_ICONS: IconName[] = [
  'cash',
  'card',
  'wallet',
  'home',
  'cart',
  'fast-food',
  'car',
  'bicycle',
  'bus',
  'medkit',
  'school',
  'game-controller',
  'gift',
  'airplane',
  'shirt',
  'paw',
  'fitness',
  'receipt',
  'phone-portrait',
  'wifi',
  'flash',
  'water',
  'trending-up',
  'briefcase',
  'heart',
];

const IconCell = styled.Pressable<{ $active: boolean; $color: string }>`
  width: 46px;
  height: 46px;
  border-radius: ${(p) => p.theme.radius.md}px;
  border-width: ${(p) => (p.$active ? 2 : StyleSheet.hairlineWidth)}px;
  border-color: ${(p) => (p.$active ? p.$color : p.theme.colors.border)};
  align-items: center;
  justify-content: center;
  background-color: ${(p) => (p.$active ? tint(p.$color) : p.theme.colors.card)};
`;

export function IconPicker({
  label,
  value,
  color,
  onChange,
}: {
  label: string;
  value: string | null | undefined;
  color?: string | null;
  onChange: (icon: string) => void;
}) {
  const theme = useAppTheme();
  const c = color ?? theme.colors.primary;
  return (
    <Field label={label}>
      <Row $wrap>
        {PRESET_ICONS.map((ic) => (
          <IconCell
            key={ic}
            $active={value === ic}
            $color={c}
            onPress={() => onChange(ic)}
            accessibilityRole="button"
            accessibilityState={{ selected: value === ic }}
            accessibilityLabel={ic}
          >
            <Icon name={ic} size={22} color={value === ic ? c : undefined} />
          </IconCell>
        ))}
      </Row>
    </Field>
  );
}

const Btn = styled.Pressable<{ $bg: string; $disabled?: boolean }>`
  height: 50px;
  border-radius: ${(p) => p.theme.radius.md}px;
  align-items: center;
  justify-content: center;
  flex-direction: row;
  gap: ${(p) => p.theme.spacing.sm}px;
  background-color: ${(p) => p.$bg};
  opacity: ${(p) => (p.$disabled ? 0.4 : 1)};
`;

export function PrimaryButton({
  title,
  onPress,
  disabled,
  color,
  testID,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
  testID?: string;
}) {
  const theme = useAppTheme();
  return (
    <Btn
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      $disabled={disabled}
      $bg={color ?? theme.colors.primary}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
    >
      <Txt $tone="textInverse" $bold>
        {title}
      </Txt>
    </Btn>
  );
}

export function SecondaryButton({
  title,
  icon,
  onPress,
}: {
  title: string;
  icon?: IconName;
  onPress: () => void;
}) {
  return (
    <Btn onPress={onPress} $bg="transparent" accessibilityRole="button">
      {icon ? <Icon name={icon} size={18} tone="primary" /> : null}
      <Txt $tone="primary" $bold>
        {title}
      </Txt>
    </Btn>
  );
}

export function DangerButton({
  title,
  onPress,
  testID,
}: {
  title: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Btn testID={testID} onPress={onPress} $bg="transparent" accessibilityRole="button">
      <Icon name="trash-outline" size={18} tone="expense" />
      <Txt $tone="expense" $bold>
        {title}
      </Txt>
    </Btn>
  );
}

const HeaderPress = styled.Pressable`
  padding: 0 ${(p) => p.theme.spacing.sm}px;
`;

/** Botão "Salvar" do cabeçalho dos formulários. */
export function HeaderSaveButton({
  onPress,
  disabled,
}: {
  onPress: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <HeaderPress onPress={onPress} disabled={disabled} hitSlop={8} accessibilityRole="button">
      <Txt $bold $tone={disabled ? 'textSecondary' : 'primary'}>
        {t('common.save')}
      </Txt>
    </HeaderPress>
  );
}

const FormScroll = styled.ScrollView`
  flex: 1;
  background-color: ${(p) => p.theme.colors.background};
`;

const KAV = styled.KeyboardAvoidingView`
  flex: 1;
`;

/** Corpo dos formulários em modal: rolagem e teclado sem cobrir os campos. */
export function FormBody({ children }: { children: ReactNode }) {
  const theme = useAppTheme();
  return (
    <KAV behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FormScroll
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </FormScroll>
      <DialogHost />
    </KAV>
  );
}
