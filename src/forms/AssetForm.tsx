import { Stack as RouterStack, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { confirmDestructive } from '@/components/dialogs';
import {
  ColorPicker,
  DangerButton,
  DateField,
  FormBody,
  HeaderSaveButton,
  IconPicker,
  MoneyInput,
  PickerField,
  PrimaryButton,
  SecondaryButton,
  Segmented,
  TextField,
} from '@/components/form';
import { createAsset, setAssetArchived, updateAsset, type AssetInput } from '@/db/mutations';
import { useAsset, useSettings } from '@/db/queries';
import { ASSET_KINDS, type AssetKind } from '@/domain/assets';
import { CURRENCY_CODES, CURRENCY_SYMBOLS, type CurrencyCode } from '@/domain/currency';
import { type ISODate, todayISO } from '@/domain/dates';
import { assetSchema, firstError } from '@/domain/schemas';
import { PRESET_COLORS } from '@/theme';

const KIND_ICONS: Record<AssetKind, string> = { PROPERTY: 'home', VEHICLE: 'car', OTHER: 'cube' };

export function AssetForm({ assetId }: { assetId?: string }) {
  const { t } = useTranslation();
  const editing = !!assetId;
  const { data: existing } = useAsset(assetId);
  const settings = useSettings();

  const [name, setName] = useState('');
  const [kind, setKind] = useState<AssetKind>('PROPERTY');
  const [currency, setCurrency] = useState<CurrencyCode>('BRL');
  const [color, setColor] = useState<string>(PRESET_COLORS[2]);
  const [icon, setIcon] = useState<string>('home');
  const [iconTouched, setIconTouched] = useState(false);
  const [valueMinor, setValueMinor] = useState(0);
  const [valuedOn, setValuedOn] = useState<ISODate>(todayISO());
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const row = existing?.[0];
  // Preenche os campos uma vez, quando os dados chegam (atualização durante o render).
  if (!loaded) hydrate();
  function hydrate() {
    if (!editing) {
      if (!settings) return;
      setCurrency(settings.currency as CurrencyCode);
      setLoaded(true);
      return;
    }
    if (!row) return;
    setName(row.name);
    setKind(row.kind);
    setCurrency(row.currency as CurrencyCode);
    setColor(row.color ?? PRESET_COLORS[2]);
    setIcon(row.icon ?? KIND_ICONS[row.kind]);
    setIconTouched(true);
    setLoaded(true);
  }

  function changeKind(k: AssetKind) {
    setKind(k);
    if (!iconTouched) setIcon(KIND_ICONS[k]);
  }

  async function handleSave() {
    const input: AssetInput = { name: name.trim(), kind, currency, color, icon };
    const err = firstError(assetSchema.safeParse(input));
    if (err) return setError(err);
    if (editing && assetId) await updateAsset(assetId, input);
    else await createAsset(input, valueMinor > 0 ? { valueMinor, valuedOn } : undefined);
    router.back();
  }

  async function toggleArchive() {
    if (!assetId || !row) return;
    if (
      !row.archived &&
      !(await confirmDestructive(
        t('asset.archiveTitle'),
        t('asset.archiveMessage'),
        t('asset.archive'),
      ))
    )
      return;
    await setAssetArchived(assetId, !row.archived);
    router.back();
  }

  return (
    <>
      <RouterStack.Screen
        options={{
          title: editing ? t('asset.editTitle') : t('asset.newTitle'),
          headerRight: () => <HeaderSaveButton onPress={handleSave} />,
        }}
      />
      <FormBody>
        <TextField
          label={t('asset.name')}
          value={name}
          onChangeText={setName}
          placeholder={t('asset.namePlaceholder')}
          maxLength={60}
          error={error ? t(`errors.${error}`) : null}
          testID="asset-name"
        />
        <Segmented<AssetKind>
          label={t('asset.kind')}
          options={ASSET_KINDS.map((v) => ({ label: t(`asset.kinds.${v}`), value: v }))}
          value={kind}
          onChange={changeKind}
        />
        <PickerField
          label={t('account.currency')}
          items={CURRENCY_CODES.map((c) => ({ label: `${CURRENCY_SYMBOLS[c]} · ${c}`, value: c }))}
          value={currency}
          onSelect={(v) => setCurrency(v as CurrencyCode)}
        />
        {!editing ? (
          <>
            <MoneyInput
              testID="asset-value"
              label={t('asset.value')}
              valueMinor={valueMinor}
              onChangeMinor={setValueMinor}
              currency={currency}
            />
            <DateField label={t('asset.valuedOn')} value={valuedOn} onChange={setValuedOn} />
          </>
        ) : null}
        <ColorPicker label={t('account.color')} value={color} onChange={setColor} />
        <IconPicker
          label={t('account.icon')}
          value={icon}
          color={color}
          onChange={(v) => {
            setIcon(v);
            setIconTouched(true);
          }}
        />
        <PrimaryButton
          title={editing ? t('tx.saveChanges') : t('asset.create')}
          onPress={handleSave}
          color={color}
        />
        {editing && row ? (
          row.archived ? (
            <SecondaryButton
              title={t('asset.unarchive')}
              icon="archive-outline"
              onPress={toggleArchive}
            />
          ) : (
            <DangerButton title={t('asset.archive')} onPress={toggleArchive} />
          )
        ) : null}
      </FormBody>
    </>
  );
}
