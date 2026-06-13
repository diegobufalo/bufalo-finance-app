/**
 * Tema visual inspirado no Instagram: fundo branco, tipografia escura,
 * cinzas sutis para bordas/secundário e o gradiente da marca para destaques.
 */

export const colors = {
  background: '#FFFFFF',
  surface: '#FAFAFA',
  card: '#FFFFFF',
  border: '#DBDBDB',
  borderLight: '#EFEFEF',

  text: '#262626',
  textSecondary: '#8E8E8E',
  textInverse: '#FFFFFF',

  // Ações (azul Instagram)
  primary: '#0095F6',
  primaryPressed: '#1877F2',

  // Semântica financeira
  income: '#2EA043', // verde — entradas
  expense: '#ED4956', // vermelho Instagram — saídas
  warning: '#F58529', // laranja — boletos/projeções

  // Gradiente da marca (logo, FAB, destaques)
  gradient: ['#FEDA77', '#F58529', '#DD2A7B', '#8134AF', '#515BD4'] as const,

  // Estados
  disabled: '#B2DFFC',
  overlay: 'rgba(0,0,0,0.5)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 16,
  pill: 999,
} as const;

export const typography = {
  title: { fontSize: 24, fontWeight: '700' as const, color: colors.text },
  heading: { fontSize: 18, fontWeight: '600' as const, color: colors.text },
  body: { fontSize: 15, fontWeight: '400' as const, color: colors.text },
  label: { fontSize: 13, fontWeight: '600' as const, color: colors.textSecondary },
  caption: { fontSize: 12, fontWeight: '400' as const, color: colors.textSecondary },
  amount: { fontSize: 28, fontWeight: '700' as const, color: colors.text },
} as const;

export const theme = { colors, spacing, radius, typography };
export type Theme = typeof theme;
