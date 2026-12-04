import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { HamburgerButton } from '@/components/HamburgerButton';
import { HideAmountsButton } from '@/components/HideAmountsButton';
import { useAppTheme } from '@/components/ThemeProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];

function icon(on: IconName, off: IconName) {
  return function TabIcon({
    color,
    size,
    focused,
  }: {
    color: unknown;
    size: number;
    focused: boolean;
  }) {
    return <Ionicons name={focused ? on : off} size={size} color={color as string} />;
  };
}

export default function TabsLayout() {
  const theme = useAppTheme();
  const { t } = useTranslation();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.background },
        headerTitleStyle: { fontWeight: '700', color: theme.colors.text },
        headerShadowVisible: false,
        headerLeft: () => <HamburgerButton />,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarStyle: {
          backgroundColor: theme.colors.background,
          borderTopColor: theme.colors.border,
        },
        sceneStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('nav.home'),
          tabBarIcon: icon('home', 'home-outline'),
          headerRight: () => <HideAmountsButton />,
        }}
      />
      <Tabs.Screen
        name="income"
        options={{
          title: t('nav.income'),
          tabBarIcon: icon('arrow-down-circle', 'arrow-down-circle-outline'),
        }}
      />
      <Tabs.Screen
        name="expenses"
        options={{
          title: t('nav.expenses'),
          tabBarIcon: icon('arrow-up-circle', 'arrow-up-circle-outline'),
        }}
      />
      <Tabs.Screen
        name="projection"
        options={{
          title: t('nav.projection'),
          tabBarIcon: icon('analytics', 'analytics-outline'),
        }}
      />
    </Tabs>
  );
}
