import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import { MoneyInput, type PickerItem, PickerField, SecondaryButton } from '@/components/form';
import { Card, Icon, Row, Stack, Txt } from '@/components/ui';
import { type SplitPart, splitRemainder } from '@/domain/splits';
import { useFormat } from '@/i18n';
import { uuid } from '@/lib/uuid';

export type SplitDraft = { key: string; categoryId: string | null; amountMinor: number };

export function newDraft(categoryId: string | null = null, amountMinor = 0): SplitDraft {
  return { key: uuid(), categoryId, amountMinor };
}

/**
 * Partes como vão para o banco. A primeira não tem valor próprio: fica com o que sobra do
 * total depois das outras, então a soma sempre bate.
 */
export function draftsToParts(totalMinor: number, drafts: SplitDraft[]): SplitPart[] {
  const rest = drafts
    .slice(1)
    .map((d) => ({ categoryId: d.categoryId, amountMinor: d.amountMinor }));
  return [
    { categoryId: drafts[0]?.categoryId ?? null, amountMinor: splitRemainder(totalMinor, rest) },
    ...rest,
  ];
}

/** Divisão de um lançamento em categorias: uma linha por categoria com o seu valor. */
export function SplitEditor({
  totalMinor,
  currency,
  drafts,
  onChange,
  categoryItems,
  error,
}: {
  totalMinor: number;
  currency: string;
  drafts: SplitDraft[];
  onChange: (drafts: SplitDraft[]) => void;
  categoryItems: PickerItem[];
  error?: string | null;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const parts = draftsToParts(totalMinor, drafts);
  const update = (key: string, patch: Partial<SplitDraft>) =>
    onChange(drafts.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  return (
    <Card style={{ gap: 12 }} testID="split-editor">
      <Txt $variant="label" $upper>
        {t('tx.splitTitle')}
      </Txt>
      {drafts.map((d, i) => (
        <Stack key={d.key} $gap={8}>
          <Row $gap={8}>
            <Stack $flex>
              <PickerField
                label={t('tx.splitPart', { n: i + 1 })}
                items={categoryItems}
                value={d.categoryId}
                onSelect={(v) => update(d.key, { categoryId: v })}
                placeholder={t('tx.selectCategory')}
              />
            </Stack>
            {drafts.length > 2 ? (
              <Pressable
                onPress={() => onChange(drafts.filter((x) => x.key !== d.key))}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('tx.splitRemove', { n: i + 1 })}
              >
                <Icon name="close-circle" size={22} tone="textSecondary" />
              </Pressable>
            ) : null}
          </Row>
          {i === 0 ? (
            <Row $between>
              <Txt $variant="caption">{t('tx.splitRemainder')}</Txt>
              <Txt $bold $tone={parts[0].amountMinor > 0 ? 'text' : 'expense'} testID="split-first">
                {f.money(parts[0].amountMinor, currency)}
              </Txt>
            </Row>
          ) : (
            <MoneyInput
              testID={`split-amount-${i}`}
              label={t('tx.amount')}
              valueMinor={d.amountMinor}
              onChangeMinor={(v) => update(d.key, { amountMinor: v })}
              currency={currency}
            />
          )}
        </Stack>
      ))}
      <SecondaryButton
        icon="add"
        title={t('tx.splitAdd')}
        onPress={() => onChange([...drafts, newDraft()])}
      />
      {error ? (
        <Txt $variant="caption" $tone="expense" accessibilityLiveRegion="polite">
          {t(`errors.${error}`)}
        </Txt>
      ) : null}
    </Card>
  );
}
