import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { markBudgetAlertsSent } from '@/db/mutations';
import { useBudgets, useCategoryMap, useSettings, useSpendRows } from '@/db/queries';
import { monthBudgets, pendingBudgetAlerts, spendingByMonth } from '@/domain/budget';
import { endOfMonthISO, monthKey, todayISO } from '@/domain/dates';
import { useFormat } from '@/i18n';
import { notifyNow } from '@/lib/reminders';

/**
 * Avisa (notificação local) quando uma categoria chega a 80% da meta do mês e quando passa
 * de 100%, uma vez por nível. Usa a mesma permissão dos lembretes.
 */
export function BudgetAlerts({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const f = useFormat();
  const settings = useSettings();
  const budgets = useBudgets();
  const categories = useCategoryMap();
  const today = todayISO();
  const month = monthKey(today);
  const includeProjected = settings?.budgetIncludesProjected ?? false;
  const sentJson = settings?.budgetAlertsSent ?? null;
  const rows = useSpendRows(includeProjected, endOfMonthISO(today));

  const alerts = useMemo(() => {
    const sent = new Set<string>(sentJson ? JSON.parse(sentJson) : []);
    const currencies = [...new Set(budgets.map((b) => b.currency))];
    return currencies.flatMap((currency) => {
      const list = monthBudgets(
        budgets,
        spendingByMonth(rows, currency, includeProjected),
        month,
        currency,
      );
      return pendingBudgetAlerts(list, month, sent).map((a) => {
        const b = list.find((x) => x.categoryId === a.categoryId)!;
        return {
          key: a.key,
          title: t(a.level === 'over' ? 'budget.alertOverTitle' : 'budget.alertWarnTitle', {
            category: categories.get(a.categoryId)?.name ?? '',
          }),
          body: t('budget.alertBody', {
            spent: f.money(b.spentMinor, currency),
            available: f.money(b.availableMinor, currency),
          }),
        };
      });
    });
  }, [sentJson, budgets, rows, includeProjected, month, categories, t, f]);
  const key = alerts.map((a) => a.key).join('|');

  useEffect(() => {
    if (!enabled || alerts.length === 0) return;
    (async () => {
      for (const a of alerts) await notifyNow(a.title, a.body);
      await markBudgetAlertsSent(
        alerts.map((a) => a.key),
        month,
      );
    })().catch(() => undefined);
    // `key` resume a lista; evita avisar de novo enquanto nada mudou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);

  return null;
}
