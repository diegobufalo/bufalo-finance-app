import { Ionicons } from '@expo/vector-icons';
import { Drawer } from 'expo-router/drawer';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/components/ThemeProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];

function icon(name: IconName) {
  return function DrawerIcon({ color, size }: { color: unknown; size: number }) {
    return <Ionicons name={name} size={size} color={color as string} />;
  };
}

export default function DrawerLayout() {
  const theme = useAppTheme();
  const { t } = useTranslation();
  return (
    <Drawer
      screenOptions={{
        headerTintColor: theme.colors.text,
        headerStyle: { backgroundColor: theme.colors.background },
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        drawerActiveTintColor: theme.colors.primary,
        drawerInactiveTintColor: theme.colors.text,
        drawerStyle: { backgroundColor: theme.colors.background },
        drawerLabelStyle: { fontSize: 15 },
        sceneStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Drawer.Screen
        name="(tabs)"
        options={{
          // As abas têm cabeçalho próprio.
          headerShown: false,
          title: 'Bufalo Finance',
          drawerLabel: t('nav.home'),
          drawerIcon: icon('home-outline'),
        }}
      />
      <Drawer.Screen
        name="accounts"
        options={{ title: t('nav.accounts'), drawerIcon: icon('card-outline') }}
      />
      <Drawer.Screen
        name="goals"
        options={{ title: t('nav.goals'), drawerIcon: icon('speedometer-outline') }}
      />
      <Drawer.Screen
        name="assets"
        options={{ title: t('nav.assets'), drawerIcon: icon('home-outline') }}
      />
      <Drawer.Screen
        name="calendar"
        options={{ title: t('nav.calendar'), drawerIcon: icon('calendar-outline') }}
      />
      <Drawer.Screen
        name="networth"
        options={{ title: t('nav.netWorth'), drawerIcon: icon('stats-chart-outline') }}
      />
      <Drawer.Screen
        name="categories"
        options={{ title: t('nav.categories'), drawerIcon: icon('pricetags-outline') }}
      />
      <Drawer.Screen
        name="recurrences"
        options={{ title: t('nav.recurrences'), drawerIcon: icon('repeat-outline') }}
      />
      <Drawer.Screen
        name="reports"
        options={{ title: t('nav.reports'), drawerIcon: icon('bar-chart-outline') }}
      />
      <Drawer.Screen
        name="backup"
        options={{ title: t('nav.backup'), drawerIcon: icon('cloud-download-outline') }}
      />
      <Drawer.Screen
        name="settings"
        options={{ title: t('nav.settings'), drawerIcon: icon('settings-outline') }}
      />
    </Drawer>
  );
}
