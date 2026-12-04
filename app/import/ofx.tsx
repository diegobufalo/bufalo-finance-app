import { Stack as RouterStack, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { showMessage } from '@/components/dialogs';
import { FormBody, PickerField, PrimaryButton, SecondaryButton } from '@/components/form';
import { Card, ListRow, Txt } from '@/components/ui';
import { importStatement } from '@/db/mutations';
import { useAccounts, useCategories, useImportContext } from '@/db/queries';
import { isCreditCard } from '@/domain/balance';
import type { CurrencyCode } from '@/domain/currency';
import { addMonthKey, invoiceMonthFor } from '@/domain/invoice';
import { OfxFormatError, type OfxStatement, planImport } from '@/domain/ofx';
import { useFormat } from '@/i18n';
import { pickOfx } from '@/lib/backupFiles';
import { captureError } from '@/lib/sentry';

/**
 * Importar extrato OFX: escolhe o arquivo e a conta, revisa (marcar, desmarcar, trocar a
 * categoria) e grava. Reimportar o mesmo arquivo não duplica nada.
 */
export default function ImportOfxRoute() {
  const { t } = useTranslation();
  const f = useFormat();
  const [statement, setStatement] = useState<OfxStatement | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [invoiceMonth, setInvoiceMonth] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<Set<string>>(() => new Set());
  const [categoryOf, setCategoryOf] = useState<Map<string, string | null>>(() => new Map());
  const { data: accounts } = useAccounts();
  const { data: expenseCats } = useCategories('EXPENSE');
  const { data: incomeCats } = useCategories('INCOME');
  const ctx = useImportContext(accountId);

  const account = (accounts ?? []).find((a) => a.id === accountId);
  const choices = (accounts ?? []).filter(
    (a) =>
      (!statement?.currency || a.currency === statement.currency) &&
      isCreditCard(a) === !!statement?.isCreditCard,
  );
  const items = useMemo(
    () =>
      statement && accountId
        ? planImport(statement, accountId, ctx.externalIds, ctx.history, ctx.projected)
        : [],
    [statement, accountId, ctx],
  );
  const pending = items.filter((i) => !i.duplicate);
  const chosen = pending.filter((i) => !skipped.has(i.externalId));

  // Fatura do arquivo: a da compra mais recente, ajustável um mês para cada lado.
  const lastDate = items.length ? items[items.length - 1].date : null;
  const baseInvoice =
    account && isCreditCard(account) && lastDate
      ? invoiceMonthFor(lastDate, account.closingDay)
      : null;
  const invoice = invoiceMonth ?? baseInvoice;

  async function pick() {
    try {
      const s = await pickOfx();
      if (!s) return;
      setStatement(s);
      setAccountId(null);
      setInvoiceMonth(null);
      setSkipped(new Set());
      setCategoryOf(new Map());
    } catch (e) {
      if (!(e instanceof OfxFormatError)) captureError(e);
      showMessage(t('ofx.invalid'));
    }
  }

  function save() {
    if (!account) return;
    const list = chosen.map((i) =>
      categoryOf.has(i.externalId) ? { ...i, categoryId: categoryOf.get(i.externalId)! } : i,
    );
    const r = importStatement(
      account.id,
      account.currency as CurrencyCode,
      list,
      isCreditCard(account) ? invoice : null,
    );
    showMessage(t('ofx.done', { created: r.created, confirmed: r.confirmed }));
    router.back();
  }

  const toggle = (id: string) =>
    setSkipped((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <RouterStack.Screen options={{ title: t('ofx.title') }} />
      <FormBody>
        {!statement ? <Txt>{t('ofx.intro')}</Txt> : null}
        <SecondaryButton
          icon="document-text-outline"
          title={statement ? t('ofx.pickOther') : t('ofx.pick')}
          onPress={pick}
        />
        {statement ? (
          <>
            <Txt $variant="caption">
              {t('ofx.summary', {
                count: statement.transactions.length,
                account: statement.bankAccountId ?? '?',
              })}
            </Txt>
            <PickerField
              label={t(statement.isCreditCard ? 'ofx.card' : 'ofx.account')}
              items={choices.map((a) => ({
                label: a.name,
                value: a.id,
                icon: a.icon,
                color: a.color,
              }))}
              value={accountId}
              onSelect={setAccountId}
              placeholder={t('tx.selectAccount')}
              hint={choices.length === 0 ? t('ofx.noAccount') : undefined}
            />
          </>
        ) : null}
        {baseInvoice && invoice ? (
          <PickerField
            label={t('ofx.invoice')}
            hint={t('ofx.invoiceHint')}
            items={[-1, 0, 1].map((n) => {
              const m = addMonthKey(baseInvoice, n);
              return { label: f.monthYear(`${m}-01`), value: m };
            })}
            value={invoice}
            onSelect={setInvoiceMonth}
          />
        ) : null}
        {account ? (
          <>
            <Txt $variant="caption">
              {t('ofx.review', {
                count: chosen.length,
                duplicates: items.length - pending.length,
              })}
            </Txt>
            {items.map((i) => {
              const on = !i.duplicate && !skipped.has(i.externalId);
              const cats = i.type === 'EXPENSE' ? expenseCats : incomeCats;
              const cat = categoryOf.has(i.externalId)
                ? categoryOf.get(i.externalId)
                : i.categoryId;
              const status = i.duplicate
                ? t('ofx.duplicate')
                : i.projectedId
                  ? t('ofx.confirmsProjected')
                  : null;
              return (
                <Card key={i.externalId} style={{ opacity: on ? 1 : 0.5, paddingVertical: 4 }}>
                  <ListRow
                    icon={on ? 'checkbox' : 'square-outline'}
                    title={i.description || t('list.noCategory')}
                    subtitle={[f.date(i.date), status].filter(Boolean).join(' · ')}
                    onPress={i.duplicate ? undefined : () => toggle(i.externalId)}
                    right={
                      <Txt $bold $tone={i.type === 'EXPENSE' ? 'expense' : 'income'}>
                        {f.signed(
                          i.type === 'EXPENSE' ? -i.amountMinor : i.amountMinor,
                          account.currency,
                        )}
                      </Txt>
                    }
                  />
                  {on && !i.projectedId ? (
                    <PickerField
                      label={t('tx.category')}
                      items={[
                        { label: t('list.noCategory'), value: '' },
                        ...(cats ?? []).map((c) => ({
                          label: c.name,
                          value: c.id,
                          icon: c.icon,
                          color: c.color,
                        })),
                      ]}
                      value={cat ?? ''}
                      onSelect={(v) =>
                        setCategoryOf((cur) => new Map(cur).set(i.externalId, v || null))
                      }
                    />
                  ) : null}
                </Card>
              );
            })}
            <PrimaryButton
              title={t('ofx.import', { count: chosen.length })}
              onPress={save}
              disabled={chosen.length === 0}
            />
          </>
        ) : null}
      </FormBody>
    </>
  );
}
