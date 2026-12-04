import { Stack as RouterStack, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DateField,
  FormBody,
  HeaderSaveButton,
  MoneyInput,
  PrimaryButton,
} from '@/components/form';
import { Txt } from '@/components/ui';
import { addValuation } from '@/db/mutations';
import { useAsset, useAssetValuations } from '@/db/queries';
import { type ISODate, todayISO } from '@/domain/dates';
import { useFormat } from '@/i18n';

/** Novo valor de um patrimônio, na data informada. */
export function ValuationForm({ assetId }: { assetId: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  const asset = useAsset(assetId).data?.[0];
  const last = useAssetValuations(assetId)[0];
  const [valueMinor, setValueMinor] = useState<number | null>(null);
  const [valuedOn, setValuedOn] = useState<ISODate>(todayISO());
  const [error, setError] = useState<string | null>(null);
  const value = valueMinor ?? last?.valueMinor ?? 0;

  async function handleSave() {
    if (value <= 0) return setError('amount_required');
    await addValuation(assetId, value, valuedOn);
    router.back();
  }

  return (
    <>
      <RouterStack.Screen
        options={{
          title: t('asset.updateValue'),
          headerRight: () => <HeaderSaveButton onPress={handleSave} />,
        }}
      />
      <FormBody>
        {asset && last ? (
          <Txt $variant="caption">
            {t('asset.lastValue', {
              amount: f.money(last.valueMinor, asset.currency),
              date: f.date(last.valuedOn),
            })}
          </Txt>
        ) : null}
        <MoneyInput
          testID="valuation-amount"
          label={t('asset.value')}
          valueMinor={value}
          onChangeMinor={setValueMinor}
          currency={asset?.currency ?? 'BRL'}
          autoFocus
          error={error ? t(`errors.${error}`) : null}
        />
        <DateField label={t('asset.valuedOn')} value={valuedOn} onChange={setValuedOn} />
        <PrimaryButton title={t('common.save')} onPress={handleSave} />
      </FormBody>
    </>
  );
}
