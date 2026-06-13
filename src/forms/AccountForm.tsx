import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import {
  ColorPicker,
  DangerButton,
  IconPicker,
  MoneyInput,
  PickerField,
  PrimaryButton,
  Segmented,
  TextField,
} from '@/components/form';
import { createAccount, setAccountArchived, updateAccount, type AccountInput } from '@/db/mutations';
import { useAccount } from '@/db/queries';
import { CURRENCY_LIST, type CurrencyCode } from '@/lib/currency';
import { colors, spacing, typography } from '@/theme';

type AccType = 'WALLET' | 'BANK_CHECKING' | 'BANK_CREDIT';

export function AccountForm({ accountId }: { accountId?: string }) {
  const editing = !!accountId;
  const { data: existing } = useAccount(accountId);

  const [name, setName] = useState('');
  const [type, setType] = useState<AccType>('WALLET');
  const [currency, setCurrency] = useState<CurrencyCode>('BRL');
  const [openingBalanceMinor, setOpeningBalanceMinor] = useState(0);
  const [color, setColor] = useState<string>('#0095F6');
  const [icon, setIcon] = useState<string>('wallet');
  const [creditLimitMinor, setCreditLimitMinor] = useState(0);
  const [closingDay, setClosingDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const row = existing?.[0];
    if (!editing || !row || loaded) return;
    setName(row.name);
    setType(row.type);
    setCurrency(row.currency as CurrencyCode);
    setOpeningBalanceMinor(row.openingBalanceMinor);
    setColor(row.color ?? '#0095F6');
    setIcon(row.icon ?? 'wallet');
    setCreditLimitMinor(row.creditLimitMinor ?? 0);
    setClosingDay(row.closingDay ? String(row.closingDay) : '');
    setDueDay(row.dueDay ? String(row.dueDay) : '');
    setLoaded(true);
  }, [editing, existing, loaded]);

  const isCredit = type === 'BANK_CREDIT';
  const valid = name.trim().length > 0;

  async function handleSave() {
    if (!valid) return;
    const input: AccountInput = {
      name: name.trim(),
      type,
      currency,
      color,
      icon,
      openingBalanceMinor,
      creditLimitMinor: isCredit ? creditLimitMinor : null,
      closingDay: isCredit ? clampDay(closingDay) : null,
      dueDay: isCredit ? clampDay(dueDay) : null,
    };
    if (editing && accountId) await updateAccount(accountId, input);
    else await createAccount(input);
    router.back();
  }

  async function handleArchive() {
    if (accountId) {
      await setAccountArchived(accountId, true);
      router.back();
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen
        options={{
          title: editing ? 'Editar conta' : 'Nova conta',
          headerRight: () => (
            <Pressable onPress={handleSave} disabled={!valid} hitSlop={8}>
              <Text style={[styles.save, !valid && styles.saveDisabled]}>Salvar</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextField label="Nome" value={name} onChangeText={setName} placeholder="Ex.: Carteira, Nubank, Itaú" />

        <Segmented<AccType>
          label="Tipo"
          options={[
            { label: 'Carteira', value: 'WALLET' },
            { label: 'Conta', value: 'BANK_CHECKING' },
            { label: 'Cartão', value: 'BANK_CREDIT' },
          ]}
          value={type}
          onChange={setType}
        />

        <PickerField
          label="Moeda"
          items={CURRENCY_LIST.map((c) => ({ label: `${c.label} (${c.code})`, value: c.code }))}
          value={currency}
          onSelect={(v) => setCurrency(v as CurrencyCode)}
        />

        <MoneyInput
          label={isCredit ? 'Saldo inicial da fatura' : 'Saldo inicial'}
          valueMinor={openingBalanceMinor}
          onChangeMinor={setOpeningBalanceMinor}
          currency={currency}
        />

        {isCredit ? (
          <>
            <MoneyInput
              label="Limite do cartão"
              valueMinor={creditLimitMinor}
              onChangeMinor={setCreditLimitMinor}
              currency={currency}
            />
            <TextField
              label="Dia de fechamento"
              value={closingDay}
              onChangeText={setClosingDay}
              keyboardType="number-pad"
              placeholder="1 a 31"
            />
            <TextField
              label="Dia de vencimento"
              value={dueDay}
              onChangeText={setDueDay}
              keyboardType="number-pad"
              placeholder="1 a 31"
            />
          </>
        ) : null}

        <ColorPicker value={color} onChange={setColor} />
        <IconPicker value={icon} color={color} onChange={setIcon} />

        <PrimaryButton
          title={editing ? 'Salvar alterações' : 'Criar conta'}
          onPress={handleSave}
          disabled={!valid}
          color={color}
        />
        {editing ? <DangerButton title="Arquivar conta" onPress={handleArchive} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function clampDay(v: string): number | null {
  const n = Number.parseInt(v, 10);
  if (Number.isNaN(n)) return null;
  return Math.min(31, Math.max(1, n));
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  save: { ...typography.body, color: colors.primary, fontWeight: '700', paddingHorizontal: spacing.sm },
  saveDisabled: { color: colors.textSecondary },
});
