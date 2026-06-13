import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import {
  ColorPicker,
  DangerButton,
  IconPicker,
  PrimaryButton,
  Segmented,
  TextField,
} from '@/components/form';
import { createCategory, deleteCategory, updateCategory, type CategoryInput } from '@/db/mutations';
import { useCategory } from '@/db/queries';
import { colors, spacing, typography } from '@/theme';

type Kind = 'INCOME' | 'EXPENSE';

export function CategoryForm({
  categoryId,
  initialKind = 'EXPENSE',
}: {
  categoryId?: string;
  initialKind?: Kind;
}) {
  const editing = !!categoryId;
  const { data: existing } = useCategory(categoryId);

  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>(initialKind);
  const [color, setColor] = useState('#0095F6');
  const [icon, setIcon] = useState('pricetag');
  const [isDefault, setIsDefault] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const row = existing?.[0];
    if (!editing || !row || loaded) return;
    setName(row.name);
    setKind(row.kind);
    setColor(row.color ?? '#0095F6');
    setIcon(row.icon ?? 'pricetag');
    setIsDefault(row.isDefault);
    setLoaded(true);
  }, [editing, existing, loaded]);

  const valid = name.trim().length > 0;

  async function handleSave() {
    if (!valid) return;
    const input: CategoryInput = { name: name.trim(), kind, color, icon };
    if (editing && categoryId) await updateCategory(categoryId, input);
    else await createCategory(input);
    router.back();
  }

  async function handleDelete() {
    if (categoryId) {
      await deleteCategory(categoryId);
      router.back();
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen
        options={{
          title: editing ? 'Editar categoria' : 'Nova categoria',
          headerRight: () => (
            <Pressable onPress={handleSave} disabled={!valid} hitSlop={8}>
              <Text style={[styles.save, !valid && styles.saveDisabled]}>Salvar</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextField label="Nome" value={name} onChangeText={setName} placeholder="Ex.: Mercado, Salário" />

        <Segmented<Kind>
          label="Tipo"
          options={[
            { label: 'Saída', value: 'EXPENSE', color: colors.expense },
            { label: 'Entrada', value: 'INCOME', color: colors.income },
          ]}
          value={kind}
          onChange={setKind}
        />

        <ColorPicker value={color} onChange={setColor} />
        <IconPicker value={icon} color={color} onChange={setIcon} />

        <PrimaryButton
          title={editing ? 'Salvar alterações' : 'Criar categoria'}
          onPress={handleSave}
          disabled={!valid}
          color={color}
        />
        {editing && !isDefault ? (
          <DangerButton title="Excluir categoria" onPress={handleDelete} />
        ) : null}
        {editing && isDefault ? (
          <Text style={styles.defaultNote}>Categorias padrão não podem ser excluídas.</Text>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  save: { ...typography.body, color: colors.primary, fontWeight: '700', paddingHorizontal: spacing.sm },
  saveDisabled: { color: colors.textSecondary },
  defaultNote: { ...typography.caption, textAlign: 'center' },
});
