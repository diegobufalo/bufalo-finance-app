import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { DialogHost } from '@/components/DialogHost';
import { LockGate } from '@/components/LockGate';
import { ReminderSync } from '@/components/ReminderSync';
import { ThemeProvider, type ThemeSetting, useAppTheme } from '@/components/ThemeProvider';
import { Icon, Screen, Txt } from '@/components/ui';
import { db, openDatabase } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { ensureSettings } from '@/db/mutations';
import { useSettings } from '@/db/queries';
import { materializeRecurrences } from '@/db/recurrence';
import i18n, { resolveLanguage } from '@/i18n';
import { captureError, initSentry, wrapRoot } from '@/lib/sentry';

initSentry();

function RootLayout() {
  const [dbReady, setDbReady] = useState(false);
  const [openError, setOpenError] = useState<Error | null>(null);

  useEffect(() => {
    openDatabase()
      .then(() => setDbReady(true))
      .catch((e: Error) => {
        captureError(e);
        setOpenError(e);
      });
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {openError ? <StartupError message={openError.message} /> : dbReady ? <Boot /> : <Loading />}
    </GestureHandlerRootView>
  );
}

/** Migrações, configurações, idioma e recorrências vencidas, com o banco já aberto. */
function Boot() {
  const { success, error } = useMigrations(db, migrations);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!success) return;
    ensureSettings()
      .then((s) => {
        i18n.changeLanguage(resolveLanguage(s.locale));
        materializeRecurrences();
        setReady(true);
      })
      .catch(captureError);
  }, [success]);

  // Ao voltar do segundo plano num dia novo, grava as ocorrências que venceram.
  useEffect(() => {
    if (!ready) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        try {
          materializeRecurrences();
        } catch (e) {
          captureError(e);
        }
      }
    });
    return () => sub.remove();
  }, [ready]);

  if (error) return <StartupError message={error.message} />;
  return ready ? <App /> : <Loading />;
}

function App() {
  const settings = useSettings();
  const locale = settings?.locale;

  useEffect(() => {
    if (locale) i18n.changeLanguage(resolveLanguage(locale));
  }, [locale]);

  if (!settings) return <Loading />;
  return (
    <ThemeProvider setting={settings.theme as ThemeSetting}>
      <LockGate enabled={settings.lockEnabled}>
        <Navigation onboardingDone={settings.onboardingDone} />
      </LockGate>
      <ReminderSync enabled={settings.remindersEnabled} />
      <DialogHost />
    </ThemeProvider>
  );
}

function Navigation({ onboardingDone }: { onboardingDone: boolean }) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerTintColor: theme.colors.text,
          headerStyle: { backgroundColor: theme.colors.background },
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Protected guard={!onboardingDone}>
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={onboardingDone}>
          <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
          <Stack.Screen
            name="transaction/new"
            options={{ presentation: 'modal', title: t('tx.newTitle') }}
          />
          <Stack.Screen
            name="transaction/[id]"
            options={{ presentation: 'modal', title: t('tx.editTitle') }}
          />
          <Stack.Screen
            name="transaction/occurrence"
            options={{ presentation: 'modal', title: t('tx.editTitle') }}
          />
          <Stack.Screen
            name="account/new"
            options={{ presentation: 'modal', title: t('account.newTitle') }}
          />
          <Stack.Screen
            name="account/[id]"
            options={{ presentation: 'modal', title: t('account.editTitle') }}
          />
          <Stack.Screen
            name="category/new"
            options={{ presentation: 'modal', title: t('category.newTitle') }}
          />
          <Stack.Screen
            name="category/[id]"
            options={{ presentation: 'modal', title: t('category.editTitle') }}
          />
          <Stack.Screen
            name="recurrence/new"
            options={{ presentation: 'modal', title: t('recurrence.newTitle') }}
          />
          <Stack.Screen
            name="recurrence/[id]"
            options={{ presentation: 'modal', title: t('recurrence.editTitle') }}
          />
        </Stack.Protected>
      </Stack>
    </>
  );
}

function Loading() {
  return (
    <ThemeProvider>
      <Screen style={{ alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" />
      </Screen>
    </ThemeProvider>
  );
}

function StartupError({ message }: { message: string }) {
  return (
    <ThemeProvider>
      <Screen $padded style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="warning" size={40} tone="expense" />
        <Txt $variant="heading">{i18n.t('errors.startup')}</Txt>
        <Txt $variant="caption" $align="center">
          {message}
        </Txt>
      </Screen>
    </ThemeProvider>
  );
}

export default wrapRoot(RootLayout);
