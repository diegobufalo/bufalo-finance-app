import type { ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { ThemeProvider as StyledThemeProvider, useTheme } from 'styled-components/native';
import { type AppTheme, darkTheme, lightTheme } from '@/theme';

export type ThemeSetting = 'system' | 'light' | 'dark';

export function resolveTheme(setting: ThemeSetting | undefined, system: string | null | undefined) {
  const dark = setting === 'dark' || ((!setting || setting === 'system') && system === 'dark');
  return dark ? darkTheme : lightTheme;
}

export function ThemeProvider({
  setting,
  children,
}: {
  setting?: ThemeSetting;
  children: ReactNode;
}) {
  const system = useColorScheme();
  return (
    <StyledThemeProvider theme={resolveTheme(setting, system)}>{children}</StyledThemeProvider>
  );
}

/** Tema atual, para ícones e opções de navegação (que não são styled components). */
export function useAppTheme(): AppTheme {
  return useTheme();
}
