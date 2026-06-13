import { Ionicons } from '@expo/vector-icons';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { db } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { materializeRecurrences } from '@/db/recurrence';
import { seedDefaultsIfEmpty } from '@/db/seed';
import { colors, spacing, typography } from '@/theme';

export default function RootLayout() {
  const { success, error } = useMigrations(db, migrations);
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    if (success) {
      seedDefaultsIfEmpty()
        .then(() => materializeRecurrences())
        .then(() => setSeeded(true))
        .catch((e) => console.error('Falha na inicialização dos dados', e));
    }
  }, [success]);

  if (error) {
    return (
      <View style={styles.center}>
        <Ionicons name="warning" size={40} color={colors.expense} />
        <Text style={styles.errorTitle}>Erro ao iniciar o banco</Text>
        <Text style={styles.errorMsg}>{error.message}</Text>
      </View>
    );
  }

  if (!success || !seeded) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={styles.flex}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.text,
          headerStyle: { backgroundColor: colors.background },
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
        <Stack.Screen name="transaction/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="transaction/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="account/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="account/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="category/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="category/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="recurrence/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="recurrence/[id]" options={{ presentation: 'modal' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    padding: spacing.xl,
    gap: spacing.md,
  },
  errorTitle: { ...typography.heading, marginTop: spacing.sm },
  errorMsg: { ...typography.caption, textAlign: 'center' },
});
