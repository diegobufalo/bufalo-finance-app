import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { addDaysISO, todayISO } from '@/domain/dates';
import { useAccounts, useCategoryMap, useProjectionInput, useUpcoming } from '@/db/queries';
import { isAvailable } from '@/domain/balance';
import { dailyProjection, firstNegative } from '@/domain/projection';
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
  const projection = useProjectionInput();
  const { data: accounts } = useAccounts();

  // Aviso 3 dias antes de uma conta ficar negativa (ou hoje, se faltar menos).
  const negative = useMemo(() => {
    const today = todayISO();
    const list = (accounts ?? []).filter(isAvailable);
    const hit = firstNegative(
      dailyProjection(projection, addDaysISO(today, 30)),
      list.map((a) => a.id),
    );
    if (!hit) return [];
    const acc = list.find((a) => a.id === hit.accountId)!;
    const warnOn = addDaysISO(hit.date, -3);
    return [
      {
        id: `negative-${hit.accountId}-${hit.date}`,
        date: warnOn > today ? warnOn : addDaysISO(today, 1),
        title: t('reminders.negativeTitle', { account: acc.name }),
        body: t('reminders.negativeBody', {
          date: f.date(hit.date),
          amount: f.money(hit.balanceMinor, acc.currency),
        }),
      },
    ];
  }, [projection, accounts, t, f]);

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
  const all = useMemo(() => [...negative, ...reminders], [negative, reminders]);
  const key = JSON.stringify(all);

  useEffect(() => {
    const run = enabled ? syncReminders(all) : clearReminders();
    run.catch(() => undefined);
    // `key` resume a lista; evita reagendar quando nada mudou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);

  return null;
}
