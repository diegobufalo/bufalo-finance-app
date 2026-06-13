import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { HamburgerButton } from '@/components/HamburgerButton';
import { colors, spacing } from '@/theme';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { fontWeight: '700', color: colors.text },
        headerShadowVisible: false,
        // Botão hambúrguer à esquerda abre o Drawer.
        headerLeft: () => <HamburgerButton />,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarShowLabel: true,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          height: 58,
          paddingBottom: spacing.sm,
          paddingTop: spacing.xs,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Início',
          tabBarLabel: 'Início',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="income"
        options={{
          title: 'Entradas',
          tabBarLabel: 'Entradas',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'arrow-down-circle' : 'arrow-down-circle-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="expenses"
        options={{
          title: 'Saídas',
          tabBarLabel: 'Saídas',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'arrow-up-circle' : 'arrow-up-circle-outline'} size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
