import { useNavigation } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { styled } from 'styled-components/native';
import { Icon } from './ui';

// O Drawer do expo-router injeta `openDrawer` na navegação das telas filhas; o cast evita
// importar @react-navigation diretamente.
type WithDrawer = { openDrawer?: () => void };

const Press = styled.Pressable`
  padding: ${(p) => p.theme.spacing.xs}px ${(p) => p.theme.spacing.md}px;
`;

export function HamburgerButton() {
  const navigation = useNavigation();
  const { t } = useTranslation();
  return (
    <Press
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('a11y.openMenu')}
      onPress={() => (navigation as unknown as WithDrawer).openDrawer?.()}
    >
      <Icon name="menu" size={26} />
    </Press>
  );
}
