import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { addDaysISO, todayISO } from '@/domain/dates';
import { useCategoryMap, useUpcoming } from '@/db/queries';
import { useFormat } from '@/i18n';
import { clearReminders, syncReminders } from '@/lib/reminders';

const WINDOW_DAYS = 60;

/** Mantém os lembretes locais iguais às contas previstas dos próximos 60 dias. */
export function ReminderSync({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const f = useFormat();
  const until = useMemo(() => addDaysISO(todayISO(), WINDOW_DAYS), []);
  const upcoming = useUpcoming(until);
  const categories = useCategoryMap();

  const reminders = useMemo(
    () =>
      upcoming
        .filter((u) => u.type === 'EXPENSE')
        .map((u) => ({
          id: u.id,
          date: u.occurredOn,
          title: t('reminders.title', {
            name: u.description || (u.categoryId ? categories.get(u.categoryId)?.name : '') || '',
          }),
          body: t('reminders.body', { amount: f.money(u.amountMinor, u.currency) }),
        })),
    [upcoming, categories, t, f],
  );
  const key = JSON.stringify(reminders);

  useEffect(() => {
    const run = enabled ? syncReminders(reminders) : clearReminders();
    run.catch(() => undefined);
    // `key` resume a lista; evita reagendar quando nada mudou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);

  return null;
}
