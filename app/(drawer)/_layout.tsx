import { Ionicons } from '@expo/vector-icons';
import { Drawer } from 'expo-router/drawer';
import { colors } from '@/theme';

export default function DrawerLayout() {
  return (
    <Drawer
      screenOptions={{
        headerTintColor: colors.text,
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        drawerActiveTintColor: colors.primary,
        drawerInactiveTintColor: colors.text,
        drawerLabelStyle: { marginLeft: -16, fontSize: 15 },
      }}
    >
      <Drawer.Screen
        name="(tabs)"
        options={{
          headerShown: false, // o grupo de tabs tem seu próprio header
          title: 'Bufalo Finance',
          drawerLabel: 'Início',
          drawerIcon: ({ color, size }) => <Ionicons name="home-outline" size={size} color={color} />,
        }}
      />
      <Drawer.Screen
        name="accounts"
        options={{
          title: 'Contas e Cartões',
          drawerIcon: ({ color, size }) => <Ionicons name="card-outline" size={size} color={color} />,
        }}
      />
      <Drawer.Screen
        name="categories"
        options={{
          title: 'Categorias',
          drawerIcon: ({ color, size }) => <Ionicons name="pricetags-outline" size={size} color={color} />,
        }}
      />
      <Drawer.Screen
        name="recurrences"
        options={{
          title: 'Recorrências',
          drawerIcon: ({ color, size }) => <Ionicons name="repeat-outline" size={size} color={color} />,
        }}
      />
      <Drawer.Screen
        name="sync"
        options={{
          title: 'Sincronização',
          drawerIcon: ({ color, size }) => <Ionicons name="cloud-upload-outline" size={size} color={color} />,
        }}
      />
      <Drawer.Screen
        name="settings"
        options={{
          title: 'Configurações',
          drawerIcon: ({ color, size }) => <Ionicons name="settings-outline" size={size} color={color} />,
        }}
      />
    </Drawer>
  );
}
