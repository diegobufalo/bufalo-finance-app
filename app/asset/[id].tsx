import { Stack as RouterStack, router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import { ShareBar } from '@/components/charts';
import { confirmDestructive } from '@/components/dialogs';
import { PrimaryButton } from '@/components/form';
import {
  Card,
  Divider,
  Icon,
  ListRow,
  Row,
  ScrollScreen,
  SectionTitle,
  Txt,
} from '@/components/ui';
import { deleteValuation } from '@/db/mutations';
import { useAsset, useAssetTransactions, useAssetValuations, useCategoryMap } from '@/db/queries';
import { assetCosts } from '@/domain/assets';
import { todayISO } from '@/domain/dates';
import { useFormat } from '@/i18n';

const RECENT = 20;

export default function AssetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const f = useFormat();
  const today = todayISO();
  const asset = useAsset(id).data?.[0];
  const valuations = useAssetValuations(id);
  const { data: txs } = useAssetTransactions(id);
  const categories = useCategoryMap();

  const costs = useMemo(() => assetCosts(txs ?? [], today), [txs, today]);
  const header = (
    <RouterStack.Screen
      options={{
        title: asset?.name ?? '',
        headerRight: () => (
          <Pressable
            onPress={() => router.push(`/asset/edit?id=${id}`)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('asset.editTitle')}
            style={{ paddingHorizontal: 8 }}
          >
            <Icon name="create-outline" size={22} />
          </Pressable>
        ),
      }}
    />
  );
  if (!asset) return header;
  const cur = asset.currency;
  const current = valuations[0];
  const maxCat = Math.max(1, ...costs.byCategory.map((c) => Math.abs(c.totalMinor)));

  async function removeValuation(valuationId: string) {
    if (!(await confirmDestructive(t('asset.deleteValueTitle'), t('asset.deleteValueMessage'))))
      return;
    await deleteValuation(valuationId);
  }

  return (
    <ScrollScreen bottomInset={32}>
      {header}
      <Card>
        <Txt $variant="label">{t('asset.currentValue')}</Txt>
        <Txt $variant="amount" testID="asset-current-value">
          {current ? f.money(current.valueMinor, cur) : '-'}
        </Txt>
        {current ? (
          <Txt $variant="caption">{t('asset.updatedOn', { date: f.date(current.valuedOn) })}</Txt>
        ) : null}
        <PrimaryButton
          title={t('asset.updateValue')}
          onPress={() => router.push(`/asset/valuation?assetId=${id}`)}
        />
      </Card>

      <SectionTitle>{t('asset.costs')}</SectionTitle>
      <Card>
        <Row $between>
          <Txt $variant="caption">{t('asset.costMonth')}</Txt>
          <Txt $bold>{f.money(costs.monthMinor, cur)}</Txt>
        </Row>
        <Row $between>
          <Txt $variant="caption">{t('asset.costYear')}</Txt>
          <Txt $bold>{f.money(costs.yearMinor, cur)}</Txt>
        </Row>
        {costs.byCategory.length > 0 ? <Divider /> : null}
        {costs.byCategory.map((c) => {
          const cat = c.categoryId ? categories.get(c.categoryId) : undefined;
          return (
            <ShareBar
              key={c.categoryId ?? 'none'}
              label={cat?.name ?? t('list.noCategory')}
              value={f.money(c.totalMinor, cur)}
              share={Math.max(0, c.totalMinor) / maxCat}
              color={cat?.color}
            />
          );
        })}
        {costs.byCategory.length === 0 ? <Txt $variant="caption">{t('asset.noCosts')}</Txt> : null}
      </Card>

      {(txs ?? []).length > 0 ? (
        <>
          <SectionTitle>{t('asset.linked')}</SectionTitle>
          <Card style={{ paddingVertical: 4 }}>
            {(txs ?? []).slice(0, RECENT).map((r, i) => {
              const cat = r.categoryId ? categories.get(r.categoryId) : undefined;
              const isIncome = r.type === 'INCOME';
              return (
                <Card key={r.id} style={{ padding: 0, borderWidth: 0 }}>
                  {i > 0 ? <Divider /> : null}
                  <ListRow
                    icon={cat?.icon ?? 'pricetag'}
                    iconColor={cat?.color}
                    title={r.description || cat?.name || t('list.noDescription')}
                    subtitle={f.date(r.occurredOn)}
                    onPress={() => router.push(`/transaction/${r.id}`)}
                    right={
                      <Txt $bold $tone={isIncome ? 'income' : 'text'}>
                        {isIncome ? '+' : '−'} {f.money(r.amountMinor, r.currency)}
                      </Txt>
                    }
                  />
                </Card>
              );
            })}
          </Card>
        </>
      ) : null}

      {valuations.length > 0 ? (
        <>
          <SectionTitle>{t('asset.history')}</SectionTitle>
          <Card style={{ paddingVertical: 4 }}>
            {valuations.map((v, i) => (
              <Card key={v.id} style={{ padding: 0, borderWidth: 0 }}>
                {i > 0 ? <Divider /> : null}
                <ListRow
                  title={f.money(v.valueMinor, cur)}
                  subtitle={f.date(v.valuedOn)}
                  right={
                    <Pressable
                      onPress={() => removeValuation(v.id)}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={t('asset.deleteValueTitle')}
                    >
                      <Icon name="trash-outline" size={18} tone="textSecondary" />
                    </Pressable>
                  }
                />
              </Card>
            ))}
          </Card>
        </>
      ) : null}
    </ScrollScreen>
  );
}
