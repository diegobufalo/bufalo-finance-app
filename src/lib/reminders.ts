import * as Notifications from 'expo-notifications';
import { fromISODate, type ISODate } from '@/domain/dates';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function requestReminderPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

export type Reminder = { id: string; date: ISODate; title: string; body: string };

/** iOS limita a 64 notificações agendadas por app. */
const MAX_SCHEDULED = 60;
const HOUR = 9;

/**
 * Troca todos os lembretes agendados pelos da lista: um por conta prevista, às 9h do dia do
 * vencimento. Datas que já passaram ficam de fora.
 */
export async function syncReminders(items: Reminder[]): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  const now = Date.now();
  const upcoming = items
    .map((r) => {
      const at = fromISODate(r.date);
      at.setHours(HOUR, 0, 0, 0);
      return { ...r, at };
    })
    .filter((r) => r.at.getTime() > now)
    .slice(0, MAX_SCHEDULED);
  for (const r of upcoming) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.id,
      content: { title: r.title, body: r.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at },
    });
  }
}

/** Mostra um aviso agora. */
export async function notifyNow(title: string, body: string): Promise<void> {
  await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
}

export async function clearReminders(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
