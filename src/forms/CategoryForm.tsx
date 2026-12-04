import { Stack as RouterStack, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { confirmDestructive } from '@/components/dialogs';
import {
  ColorPicker,
  DangerButton,
  FormBody,
  HeaderSaveButton,
  IconPicker,
  PrimaryButton,
  Segmented,
  TextField,
} from '@/components/form';
import { useAppTheme } from '@/components/ThemeProvider';
import { Txt } from '@/components/ui';
import { createCategory, deleteCategory, updateCategory, type CategoryInput } from '@/db/mutations';
import { useCategory } from '@/db/queries';
import { categorySchema, firstError } from '@/domain/schemas';
import { PRESET_COLORS } from '@/theme';

type Kind = 'INCOME' | 'EXPENSE';

export function CategoryForm({
  categoryId,
  initialKind = 'EXPENSE',
}: {
  categoryId?: string;
  initialKind?: Kind;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const editing = !!categoryId;
  const { data: existing } = useCategory(categoryId);

  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>(initialKind);
  const [color, setColor] = useState(PRESET_COLORS[5]);
  const [icon, setIcon] = useState('pricetag');
  const [isDefault, setIsDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const row = existing?.[0];
  // Preenche os campos uma vez, quando os dados chegam (atualização durante o render).
  if (!loaded) hydrate();
  function hydrate() {
    if (!editing || !row) return;
    setName(row.name);
    setKind(row.kind);
    setColor(row.color ?? PRESET_COLORS[5]);
    setIcon(row.icon ?? 'pricetag');
    setIsDefault(row.isDefault);
    setLoaded(true);
  }

  async function handleSave() {
    const input: CategoryInput = { name: name.trim(), kind, color, icon };
    const err = firstError(categorySchema.safeParse(input));
    if (err) return setError(err);
    if (editing && categoryId) await updateCategory(categoryId, input);
    else await createCategory(input);
    router.back();
  }

  async function handleDelete() {
    if (!categoryId) return;
    if (!(await confirmDestructive(t('category.deleteTitle'), t('category.deleteMessage')))) return;
    await deleteCategory(categoryId);
    router.back();
  }

  return (
    <>
      <RouterStack.Screen
        options={{
          title: editing ? t('category.editTitle') : t('category.newTitle'),
          headerRight: () => <HeaderSaveButton onPress={handleSave} />,
        }}
      />
      <FormBody>
        <TextField
          label={t('category.name')}
          value={name}
          onChangeText={setName}
          placeholder={t('category.namePlaceholder')}
          maxLength={40}
          error={error ? t(`errors.${error}`) : null}
        />
        <Segmented<Kind>
          label={t('category.kind')}
          options={[
            { label: t('tx.expense'), value: 'EXPENSE', color: theme.colors.expense },
            { label: t('tx.income'), value: 'INCOME', color: theme.colors.income },
          ]}
          value={kind}
          onChange={setKind}
        />
        <ColorPicker label={t('account.color')} value={color} onChange={setColor} />
        <IconPicker label={t('account.icon')} value={icon} color={color} onChange={setIcon} />
        <PrimaryButton
          title={editing ? t('tx.saveChanges') : t('category.create')}
          onPress={handleSave}
          color={color}
        />
        {editing && !isDefault ? (
          <DangerButton title={t('category.delete')} onPress={handleDelete} />
        ) : null}
        {editing && isDefault ? (
          <Txt $variant="caption" $align="center">
            {t('category.defaultNote')}
          </Txt>
        ) : null}
      </FormBody>
    </>
  );
}
