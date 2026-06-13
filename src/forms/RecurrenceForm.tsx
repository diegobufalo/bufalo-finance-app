import { format, parseISO } from 'date-fns';
import { Stack, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  DangerButton,
  DateField,
  Field,
  MoneyInput,
  PickerField,
  PrimaryButton,
  Segmented,
  TextField,
} from '@/components/form';
import {
  createRecurrence,
  deleteRecurrence,
  updateRecurrence,
  type RecurrenceInput,
} from '@/db/mutations';
import { materializeRecurrences } from '@/db/recurrence';
import { useAccounts, useCategories, useRecurrence } from '@/db/queries';
import type { CurrencyCode } from '@/lib/currency';
import { colors, spacing, typography } from '@/theme';

type Kind = 'INCOME' | 'EXPENSE';
type Freq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export function RecurrenceForm({ recurrenceId }: { recurrenceId?: string }) {
  const editing = !!recurrenceId;
  const { data: existing } = useRecurrence(recurrenceId);
  const { data: accounts } = useAccounts();

  const [type, setType] = useState<Kind>('EXPENSE');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [amountMinor, setAmountMinor] = useState(0);
  const [frequency, setFrequency] = useState<Freq>('MONTHLY');
  const [interval, setIntervalCount] = useState('1');
  const [startDate, setStartDate] = useState(new Date());
  const [hasEnd, setHasEnd] = useState(false);
  const [endDate, setEndDate] = useState(new Date());
  const [description, setDescription] = useState('');
  const [loaded, setLoaded] = useState(false);

  const { data: categories } = useCategories(type);

  useEffect(() => {
    const row = existing?.[0];
    if (!editing || !row || loaded) return;
    setType(row.type);
    setAccountId(row.accountId);
    setCategoryId(row.categoryId ?? null);
    setAmountMinor(row.amountMinor);
    setFrequency(row.frequency);
    setIntervalCount(String(row.intervalCount));
    setStartDate(parseISO(row.startDate));
    if (row.endDate) {
      setHasEnd(true);
      setEndDate(parseISO(row.endDate));
    }
    setDescription(row.description ?? '');
    setLoaded(true);
  }, [editing, existing, loaded]);

  useEffect(() => {
    if (!editing && !accountId && accounts && accounts.length > 0) setAccountId(accounts[0].id);
  }, [editing, accountId, accounts]);

  const selectedAccount = useMemo(
    () => accounts?.find((a) => a.id === accountId),
    [accounts, accountId],
  );
  const currency = (selectedAccount?.currency ?? 'BRL') as CurrencyCode;
  const valid = amountMinor > 0 && !!accountId;

  async function handleSave() {
    if (!valid || !accountId) return;
    const input: RecurrenceInput = {
      type,
      accountId,
      categoryId,
      description: description.trim() || null,
      amountMinor,
      currency,
      frequency,
      intervalCount: Math.max(1, Number.parseInt(interval, 10) || 1),
      startDate: format(startDate, 'yyyy-MM-dd'),
      endDate: hasEnd ? format(endDate, 'yyyy-MM-dd') : null,
    };
    if (editing && recurrenceId) await updateRecurrence(recurrenceId, input);
    else await createRecurrence(input);
    await materializeRecurrences(); // gera lançamentos realizados imediatamente
    router.back();
  }

  async function handleDelete() {
    if (recurrenceId) {
      await deleteRecurrence(recurrenceId);
      router.back();
    }
  }

  const accountItems = (accounts ?? []).map((a) => ({
    label: `${a.name} · ${a.currency}`,
    value: a.id,
    icon: a.icon,
    color: a.color,
  }));
  const categoryItems = (categories ?? []).map((c) => ({
    label: c.name,
    value: c.id,
    icon: c.icon,
    color: c.color,
  }));

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen
        options={{
          title: editing ? 'Editar recorrência' : 'Nova recorrência',
          headerRight: () => (
            <Pressable onPress={handleSave} disabled={!valid} hitSlop={8}>
              <Text style={[styles.save, !valid && styles.saveDisabled]}>Salvar</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Segmented<Kind>
          options={[
            { label: 'Saída', value: 'EXPENSE', color: colors.expense },
            { label: 'Entrada', value: 'INCOME', color: colors.income },
          ]}
          value={type}
          onChange={(v) => {
            setType(v);
            setCategoryId(null);
          }}
        />

        <MoneyInput label="Valor" valueMinor={amountMinor} onChangeMinor={setAmountMinor} currency={currency} />

        <PickerField
          label="Conta"
          items={accountItems}
          value={accountId}
          onSelect={setAccountId}
          placeholder="Selecionar conta"
        />
        <PickerField
          label="Categoria"
          items={categoryItems}
          value={categoryId}
          onSelect={setCategoryId}
          placeholder="Sem categoria"
        />

        <Segmented<Freq>
          label="Frequência"
          options={[
            { label: 'Diária', value: 'DAILY' },
            { label: 'Semanal', value: 'WEEKLY' },
            { label: 'Mensal', value: 'MONTHLY' },
            { label: 'Anual', value: 'YEARLY' },
          ]}
          value={frequency}
          onChange={setFrequency}
        />
        <TextField
          label="Repetir a cada"
          value={interval}
          onChangeText={setIntervalCount}
          keyboardType="number-pad"
          hint="1 = todo período; 2 = a cada dois períodos, etc."
        />

        <DateField label="Início" value={startDate} onChange={setStartDate} />
        <Field label="Tem data final?">
          <View style={styles.switchRow}>
            <Text style={typography.caption}>Desligado = repete indefinidamente.</Text>
            <Switch value={hasEnd} onValueChange={setHasEnd} trackColor={{ true: colors.primary }} />
          </View>
        </Field>
        {hasEnd ? <DateField label="Fim" value={endDate} onChange={setEndDate} /> : null}

        <TextField
          label="Descrição"
          value={description}
          onChangeText={setDescription}
          placeholder="Opcional (ex.: Assinatura, Aluguel)"
        />

        <PrimaryButton
          title={editing ? 'Salvar alterações' : 'Criar recorrência'}
          onPress={handleSave}
          disabled={!valid}
          color={type === 'INCOME' ? colors.income : colors.expense}
        />
        {editing ? <DangerButton title="Excluir recorrência" onPress={handleDelete} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  save: { ...typography.body, color: colors.primary, fontWeight: '700', paddingHorizontal: spacing.sm },
  saveDisabled: { color: colors.textSecondary },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
});
