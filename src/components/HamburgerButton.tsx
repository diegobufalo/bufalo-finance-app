import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { colors, spacing } from '@/theme';

// O Drawer do expo-router injeta `openDrawer` no objeto de navegação dos
// descendentes; expomos via cast para evitar importar @react-navigation/native.
type WithDrawer = { openDrawer?: () => void };

/** Botão hambúrguer que abre o Drawer (substitui o DrawerToggleButton do react-navigation). */
export function HamburgerButton() {
  const navigation = useNavigation();
  return (
    <Pressable
      hitSlop={8}
      style={styles.btn}
      onPress={() => (navigation as unknown as WithDrawer).openDrawer?.()}
    >
      <Ionicons name="menu" size={26} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
});
