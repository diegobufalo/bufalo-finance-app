import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { css, styled } from 'styled-components/native';
import { type ColorTokens, tint } from '@/theme';
import { useAppTheme } from './ThemeProvider';

export type Tone = keyof Pick<
  ColorTokens,
  | 'text'
  | 'textSecondary'
  | 'textInverse'
  | 'primary'
  | 'income'
  | 'expense'
  | 'warning'
  | 'transfer'
>;
export type Variant = 'title' | 'heading' | 'body' | 'label' | 'caption' | 'amount';
export type IconName = ComponentProps<typeof Ionicons>['name'];

const VARIANT_WEIGHT: Record<Variant, '400' | '600' | '700'> = {
  title: '700',
  heading: '600',
  body: '400',
  label: '600',
  caption: '400',
  amount: '700',
};

/** Texto do app: tamanho pela variante, cor pelo tom. Respeita o tamanho de fonte do sistema. */
export const Txt = styled.Text<{
  $variant?: Variant;
  $tone?: Tone;
  $color?: string;
  $bold?: boolean;
  $align?: 'left' | 'center' | 'right';
  $upper?: boolean;
  $flex?: boolean;
}>`
  font-size: ${(p) => p.theme.fontSize[p.$variant ?? 'body']}px;
  font-weight: ${(p) => (p.$bold ? '700' : VARIANT_WEIGHT[p.$variant ?? 'body'])};
  color: ${(p) =>
    p.$color ??
    p.theme.colors[
      p.$tone ?? (p.$variant === 'label' || p.$variant === 'caption' ? 'textSecondary' : 'text')
    ]};
  text-align: ${(p) => p.$align ?? 'left'};
  ${(p) => (p.$upper ? 'text-transform: uppercase;' : '')}
  ${(p) => (p.$flex ? 'flex: 1;' : '')}
`;

export const Screen = styled.View<{ $padded?: boolean }>`
  flex: 1;
  background-color: ${(p) => p.theme.colors.background};
  ${(p) =>
    p.$padded &&
    css`
      padding: ${p.theme.spacing.lg}px;
      gap: ${p.theme.spacing.md}px;
    `}
`;

const Scroll = styled.ScrollView`
  flex: 1;
  background-color: ${(p) => p.theme.colors.background};
`;

/** Tela com rolagem e espaço no fim para o botão "+". */
export function ScrollScreen({
  children,
  bottomInset = 96,
}: {
  children: ReactNode;
  bottomInset?: number;
}) {
  const theme = useAppTheme();
  return (
    <Scroll
      contentContainerStyle={{
        padding: theme.spacing.lg,
        gap: theme.spacing.md,
        paddingBottom: bottomInset,
      }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </Scroll>
  );
}

export const Card = styled.View<{ $row?: boolean }>`
  background-color: ${(p) => p.theme.colors.card};
  border-radius: ${(p) => p.theme.radius.lg}px;
  border-width: ${StyleSheet.hairlineWidth}px;
  border-color: ${(p) => p.theme.colors.border};
  padding: ${(p) => p.theme.spacing.lg}px;
  gap: ${(p) => p.theme.spacing.sm}px;
  ${(p) => (p.$row ? 'flex-direction: row; align-items: center;' : '')}
`;

export const Row = styled.View<{
  $gap?: number;
  $between?: boolean;
  $wrap?: boolean;
  $top?: boolean;
}>`
  flex-direction: row;
  align-items: ${(p) => (p.$top ? 'flex-start' : 'center')};
  gap: ${(p) => p.$gap ?? p.theme.spacing.sm}px;
  ${(p) => (p.$between ? 'justify-content: space-between;' : '')}
  ${(p) => (p.$wrap ? 'flex-wrap: wrap;' : '')}
`;

export const Stack = styled.View<{ $gap?: number; $flex?: boolean }>`
  gap: ${(p) => p.$gap ?? p.theme.spacing.xs}px;
  ${(p) => (p.$flex ? 'flex: 1;' : '')}
`;

export const Divider = styled.View`
  height: ${StyleSheet.hairlineWidth}px;
  background-color: ${(p) => p.theme.colors.borderLight};
`;

export const Badge = styled(Txt).attrs({ $variant: 'caption' })`
  background-color: ${(p) => p.theme.colors.surface};
  border-radius: ${(p) => p.theme.radius.sm}px;
  padding: 2px ${(p) => p.theme.spacing.sm}px;
  overflow: hidden;
`;

export const SectionTitle = styled(Txt).attrs({ $variant: 'label', $upper: true })`
  margin-top: ${(p) => p.theme.spacing.sm}px;
`;

export function Icon({
  name,
  size = 20,
  tone,
  color,
}: {
  name: IconName;
  size?: number;
  tone?: Tone;
  color?: string | null;
}) {
  const theme = useAppTheme();
  return <Ionicons name={name} size={size} color={color ?? theme.colors[tone ?? 'text']} />;
}

const Circle = styled.View<{ $size: number; $bg: string }>`
  width: ${(p) => p.$size}px;
  height: ${(p) => p.$size}px;
  border-radius: ${(p) => p.$size / 2}px;
  align-items: center;
  justify-content: center;
  background-color: ${(p) => p.$bg};
`;

/** Ícone dentro de um círculo com a cor de fundo suave (categorias e contas). */
export function IconCircle({
  name,
  color,
  size = 40,
}: {
  name: string | null | undefined;
  color: string | null | undefined;
  size?: number;
}) {
  const theme = useAppTheme();
  const c = color ?? theme.colors.textSecondary;
  return (
    <Circle $size={size} $bg={tint(c)}>
      <Ionicons name={(name as IconName) ?? 'pricetag'} size={size / 2} color={c} />
    </Circle>
  );
}

const RowPress = styled.Pressable`
  flex-direction: row;
  align-items: center;
  gap: ${(p) => p.theme.spacing.md}px;
  padding: ${(p) => p.theme.spacing.sm}px 0;
`;

/** Linha de lista: ícone, título, subtítulo e um conteúdo à direita. */
export function ListRow({
  icon,
  iconColor,
  title,
  subtitle,
  right,
  onPress,
  accessibilityLabel,
}: {
  icon?: string | null;
  iconColor?: string | null;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <RowPress
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
    >
      {icon !== undefined ? <IconCircle name={icon} color={iconColor} /> : null}
      <Stack $flex>
        <Txt $bold numberOfLines={1}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt $variant="caption" numberOfLines={1}>
            {subtitle}
          </Txt>
        ) : null}
      </Stack>
      {right}
    </RowPress>
  );
}

const SmallPress = styled.Pressable`
  flex-direction: row;
  align-items: center;
  gap: 2px;
  border-width: 1px;
  border-color: ${(p) => p.theme.colors.income};
  border-radius: ${(p) => p.theme.radius.sm}px;
  padding: 4px ${(p) => p.theme.spacing.sm}px;
`;

/** Botão pequeno de ação numa linha (ex.: "Pagar", "Recebi"). */
export function SmallButton({
  icon,
  title,
  onPress,
  accessibilityLabel,
  testID,
}: {
  icon: IconName;
  title: string;
  onPress: () => void;
  accessibilityLabel?: string;
  testID?: string;
}) {
  return (
    <SmallPress
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      testID={testID}
      hitSlop={6}
    >
      <Icon name={icon} size={14} tone="income" />
      <Txt $variant="caption" $tone="income" $bold>
        {title}
      </Txt>
    </SmallPress>
  );
}
