import type { AppTheme } from '@/theme';

// O build nativo do styled-components declara o próprio DefaultTheme; é esse que os
// componentes de styled-components/native usam.
declare module 'styled-components/native/dist/models/ThemeProvider' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  export interface DefaultTheme extends AppTheme {}
}
