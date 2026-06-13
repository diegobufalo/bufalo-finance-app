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
  Segmented,
  TextField,
} from '@/components/form';
import { useAccounts, useCategories, useTransaction } from '@/db/queries';
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
  type TransactionInput,
} from '@/db/mutations';
import type { CurrencyCode } from '@/lib/currency';
import { colors, spacing, typography } from '@/theme';

type TxType = 'INCOME' | 'EXPENSE' | 'TRANSFER';
const todayISO = () => format(new Date(), 'yyyy-MM-dd');

export function TransactionForm({
  transactionId,
  initialType = 'EXPENSE',
}: {
  transactionId?: string;
  initialType?: TxType;
}) {
  const editing = !!transactionId;
  const { data: existing } = useTransaction(transactionId);
  const { data: accounts } = useAccounts();

  const [type, setType] = useState<TxType>(initialType);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [transferAccountId, setTransferAccountId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [amountMinor, setAmountMinor] = useState(0);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState<Date>(new Date());
  const [projected, setProjected] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Categorias do tipo correspondente (transferência não usa categoria).
  const { data: categories } = useCategories(type === 'TRANSFER' ? undefined : type);

  // Prefill no modo edição (uma vez).
  useEffect(() => {
    const row = existing?.[0];
    if (!editing || !row || loaded) return;
    setType(row.type);
    setAccountId(row.accountId);
    setTransferAccountId(row.transferAccountId ?? null);
    setCategoryId(row.categoryId ?? null);
    setAmountMinor(row.amountMinor);
    setDescription(row.description ?? '');
    setDate(parseISO(row.occurredOn));
    setProjected(row.status === 'PROJECTED');
    setLoaded(true);
  }, [editing, existing, loaded]);

  // Conta padrão na criação.
  useEffect(() => {
    if (!editing && !accountId && accounts && accounts.length > 0) {
      setAccountId(accounts[0].id);
    }
  }, [editing, accountId, accounts]);

  const selectedAccount = useMemo(
    () => accounts?.find((a) => a.id === accountId),
    [accounts, accountId],
  );
  const currency = (selectedAccount?.currency ?? 'BRL') as CurrencyCode;

  const isTransfer = type === 'TRANSFER';
  const valid =
    amountMinor > 0 &&
    !!accountId &&
    (!isTransfer || (!!transferAccountId && transferAccountId !== accountId));

  const typeColor =
    type === 'INCOME' ? colors.income : type === 'EXPENSE' ? colors.expense : colors.primary;

  async function handleSave() {
    if (!valid || !accountId) return;
    const input: TransactionInput = {
      type,
      accountId,
      transferAccountId,
      categoryId,
      amountMinor,
      currency,
      description: description.trim() || null,
      occurredOn: format(date, 'yyyy-MM-dd'),
      status: projected ? 'PROJECTED' : 'CONFIRMED',
    };
    if (editing && transactionId) await updateTransaction(transactionId, input);
    else await createTransaction(input);
    router.back();
  }

  async function handleDelete() {
    if (transactionId) {
      await deleteTransaction(transactionId);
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
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Stack.Screen
        options={{
          title: editing ? 'Editar transação' : 'Nova transação',
          headerRight: () => (
            <Pressable onPress={handleSave} disabled={!valid} hitSlop={8}>
              <Text style={[styles.save, !valid && styles.saveDisabled]}>Salvar</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Segmented<TxType>
          options={[
            { label: 'Saída', value: 'EXPENSE', color: colors.expense },
            { label: 'Entrada', value: 'INCOME', color: colors.income },
            { label: 'Transfer.', value: 'TRANSFER', color: colors.primary },
          ]}
          value={type}
          onChange={(v) => {
            setType(v);
            setCategoryId(null);
          }}
        />

        <MoneyInput
          label="Valor"
          valueMinor={amountMinor}
          onChangeMinor={setAmountMinor}
          currency={currency}
        />

        {accounts && accounts.length === 0 ? (
          <Text style={styles.warn}>
            Crie uma conta primeiro (menu → Contas e Cartões) para registrar lançamentos.
          </Text>
        ) : null}

        <PickerField
          label={isTransfer ? 'De (origem)' : 'Conta'}
          items={accountItems}
          value={accountId}
          onSelect={setAccountId}
          placeholder="Selecionar conta"
        />

        {isTransfer ? (
          <PickerField
            label="Para (destino)"
            items={accountItems.filter((i) => i.value !== accountId)}
            value={transferAccountId}
            onSelect={setTransferAccountId}
            placeholder="Selecionar conta de destino"
          />
        ) : (
          <PickerField
            label="Categoria"
            items={categoryItems}
            value={categoryId}
            onSelect={setCategoryId}
            placeholder="Sem categoria"
          />
        )}

        <DateField label="Data" value={date} onChange={setDate} />

        <TextField
          label="Descrição"
          value={description}
          onChangeText={setDescription}
          placeholder="Opcional (ex.: Conta de luz)"
        />

        {!isTransfer ? (
          <Field label="Pagamento previsto (boleto)">
            <View style={styles.switchRow}>
              <Text style={typography.caption}>
                Marque para registrar como previsto até a confirmação.
              </Text>
              <Switch
                value={projected}
                onValueChange={setProjected}
                trackColor={{ true: colors.warning }}
              />
            </View>
          </Field>
        ) : null}

        <Pressable
          onPress={handleSave}
          disabled={!valid}
          style={[styles.saveBtn, { backgroundColor: typeColor }, !valid && styles.btnDisabled]}
        >
          <Text style={styles.saveBtnText}>{editing ? 'Salvar alterações' : 'Adicionar'}</Text>
        </Pressable>

        {editing ? <DangerButton title="Excluir transação" onPress={handleDelete} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  save: { ...typography.body, color: colors.primary, fontWeight: '700', paddingHorizontal: spacing.sm },
  saveDisabled: { color: colors.textSecondary },
  warn: { ...typography.caption, color: colors.warning },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  saveBtn: { height: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  btnDisabled: { opacity: 0.4 },
  saveBtnText: { ...typography.body, color: colors.textInverse, fontWeight: '700', fontSize: 16 },
});
