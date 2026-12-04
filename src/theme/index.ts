/**
 * Tokens visuais do Bufalo Finance. Telas e formulários não usam cor solta: leem estes tokens
 * pelos componentes de `src/components` (ou por `useAppTheme` para ícones e navegação).
 */

const palette = {
  green700: '#17624F',
  green500: '#1F8A6E',
  green300: '#5CC4A2',
  amber500: '#D98E04',
  amber300: '#F2B84B',
  red500: '#D64545',
  red300: '#F07A7A',
  blue500: '#3B7DD8',
  ink900: '#14201B',
  ink700: '#33423C',
  ink500: '#6B7A73',
  ink300: '#AEB9B4',
  ink200: '#D5DDD9',
  ink100: '#ECF1EE',
  ink50: '#F6F8F7',
  white: '#FFFFFF',
  night900: '#0E1412',
  night800: '#151D1A',
  night700: '#1C2622',
  night600: '#26332E',
  night400: '#3A4943',
};

export type ColorTokens = {
  background: string;
  surface: string;
  card: string;
  border: string;
  borderLight: string;
  text: string;
  textSecondary: string;
  textInverse: string;
  primary: string;
  primaryPressed: string;
  income: string;
  expense: string;
  warning: string;
  transfer: string;
  overlay: string;
};

export const lightColors: ColorTokens = {
  background: palette.white,
  surface: palette.ink50,
  card: palette.white,
  border: palette.ink200,
  borderLight: palette.ink100,
  text: palette.ink900,
  textSecondary: palette.ink500,
  textInverse: palette.white,
  primary: palette.green500,
  primaryPressed: palette.green700,
  income: palette.green500,
  expense: palette.red500,
  warning: palette.amber500,
  transfer: palette.blue500,
  overlay: 'rgba(0,0,0,0.5)',
};

export const darkColors: ColorTokens = {
  background: palette.night900,
  surface: palette.night800,
  card: palette.night700,
  border: palette.night400,
  borderLight: palette.night600,
  text: palette.ink100,
  textSecondary: palette.ink300,
  textInverse: palette.night900,
  primary: palette.green300,
  primaryPressed: palette.green500,
  income: palette.green300,
  expense: palette.red300,
  warning: palette.amber300,
  transfer: '#7FB0F0',
  overlay: 'rgba(0,0,0,0.65)',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 6, md: 10, lg: 16, pill: 999 } as const;

export const fontSize = { caption: 12, label: 13, body: 15, heading: 18, title: 24, amount: 28 };

/** Cores para categorias e contas criadas pelo usuário (dado, não tema). */
export const PRESET_COLORS = [
  '#D64545',
  '#D98E04',
  '#E0B13A',
  '#2F9E6E',
  '#1F8A8A',
  '#3B7DD8',
  '#4F5BD5',
  '#7A5AC8',
  '#C9508B',
  '#7D8A84',
];

export type AppTheme = {
  dark: boolean;
  colors: ColorTokens;
  spacing: typeof spacing;
  radius: typeof radius;
  fontSize: typeof fontSize;
};

export const lightTheme: AppTheme = { dark: false, colors: lightColors, spacing, radius, fontSize };
export const darkTheme: AppTheme = { dark: true, colors: darkColors, spacing, radius, fontSize };

/** Cor com transparência (hex #RRGGBB + alfa em hex), para fundos de ícones. */
export function tint(hex: string, alpha = '22'): string {
  return /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${alpha}` : hex;
}
