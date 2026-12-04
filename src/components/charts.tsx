import { styled } from 'styled-components/native';
import { useAppTheme } from './ThemeProvider';
import { Row, Stack, Txt } from './ui';

const Track = styled.View`
  height: 10px;
  border-radius: 5px;
  background-color: ${(p) => p.theme.colors.surface};
  overflow: hidden;
`;

const Fill = styled.View<{ $color: string; $share: number }>`
  height: 10px;
  border-radius: 5px;
  width: ${(p) => Math.max(0, Math.min(1, p.$share)) * 100}%;
  background-color: ${(p) => p.$color};
`;

const BarPress = styled.Pressable<{ $active: boolean }>`
  padding: ${(p) => p.theme.spacing.xs}px ${(p) => p.theme.spacing.sm}px;
  margin: 0 -${(p) => p.theme.spacing.sm}px;
  border-radius: ${(p) => p.theme.radius.sm}px;
  background-color: ${(p) => (p.$active ? p.theme.colors.surface : 'transparent')};
`;

/**
 * Barra horizontal com rótulo e valor (ex.: gasto de uma categoria). Com `onPress` vira um
 * botão; `active` destaca a barra escolhida como filtro.
 */
export function ShareBar({
  label,
  value,
  share,
  color,
  detail,
  onPress,
  active = false,
}: {
  label: string;
  value: string;
  share: number;
  color?: string | null;
  /** Texto pequeno ao lado do rótulo (ex.: "3 lançamentos · 42%"). */
  detail?: string;
  onPress?: () => void;
  active?: boolean;
}) {
  const theme = useAppTheme();
  const a11y = `${label}: ${value}, ${Math.round(share * 100)}%${detail ? `, ${detail}` : ''}`;
  const content = (
    <Stack $gap={4}>
      <Row $between>
        <Txt $flex numberOfLines={1} $bold={active}>
          {label}
          {detail ? <Txt $variant="caption"> · {detail}</Txt> : null}
        </Txt>
        <Txt $bold>{value}</Txt>
      </Row>
      <Track>
        <Fill $color={color ?? theme.colors.primary} $share={share} />
      </Track>
    </Stack>
  );
  if (!onPress) {
    return (
      <Stack accessible accessibilityLabel={a11y}>
        {content}
      </Stack>
    );
  }
  return (
    <BarPress
      $active={active}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={a11y}
    >
      {content}
    </BarPress>
  );
}

const Columns = styled.View`
  flex-direction: row;
  align-items: flex-end;
  justify-content: space-between;
  height: 140px;
  gap: ${(p) => p.theme.spacing.xs}px;
`;

const Column = styled.View`
  flex: 1;
  align-items: center;
  gap: ${(p) => p.theme.spacing.xs}px;
`;

const Bars = styled.View`
  flex-direction: row;
  align-items: flex-end;
  gap: 2px;
  height: 110px;
`;

const Bar = styled.View<{ $h: number; $color: string }>`
  width: 10px;
  height: ${(p) => Math.max(2, p.$h)}px;
  border-radius: 3px;
  background-color: ${(p) => p.$color};
`;

/** Colunas lado a lado de entradas e saídas por mês. */
export function IncomeExpenseBars({
  data,
  describe,
}: {
  data: { label: string; income: number; expense: number }[];
  describe: (d: { label: string; income: number; expense: number }) => string;
}) {
  const theme = useAppTheme();
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  return (
    <Columns>
      {data.map((d) => (
        <Column key={d.label} accessible accessibilityLabel={describe(d)}>
          <Bars>
            <Bar $h={(d.income / max) * 110} $color={theme.colors.income} />
            <Bar $h={(d.expense / max) * 110} $color={theme.colors.expense} />
          </Bars>
          <Txt $variant="caption">{d.label}</Txt>
        </Column>
      ))}
    </Columns>
  );
}
