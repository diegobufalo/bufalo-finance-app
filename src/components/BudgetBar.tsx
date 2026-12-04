import type { BudgetLevel } from '@/domain/budget';
import { ShareBar } from './charts';
import { useAppTheme } from './ThemeProvider';

/** Barra de orçamento: verde, amarela a partir de 80% e vermelha quando estoura. */
export function BudgetBar({
  level,
  ...props
}: { level: BudgetLevel } & Omit<Parameters<typeof ShareBar>[0], 'color'>) {
  const theme = useAppTheme();
  const color =
    level === 'over'
      ? theme.colors.expense
      : level === 'warn'
        ? theme.colors.warning
        : theme.colors.income;
  return <ShareBar {...props} color={color} />;
}
