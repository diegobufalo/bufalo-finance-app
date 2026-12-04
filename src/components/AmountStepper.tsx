import { useTranslation } from 'react-i18next';
import { styled } from 'styled-components/native';
import { useFormat } from '@/i18n';
import { Icon, Row, Stack, Txt } from './ui';

const StepPress = styled.Pressable`
  width: 36px;
  height: 36px;
  border-radius: 18px;
  align-items: center;
  justify-content: center;
  background-color: ${(p) => p.theme.colors.surface};
`;

/**
 * Valor ajustável com − e +, para simular. Tocar no valor volta ao original. O passo é 10% do
 * valor original, arredondado para 10 unidades da moeda (mínimo 10).
 */
export function AmountStepper({
  label,
  detail,
  value,
  original,
  currency,
  onChange,
  testID,
}: {
  label: string;
  detail?: string;
  value: number;
  original: number;
  currency: string;
  onChange: (v: number) => void;
  testID?: string;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const step = Math.max(1000, Math.round((original * 0.1) / 1000) * 1000);
  const changed = value !== original;
  return (
    <Row $between $gap={8}>
      <Stack $flex>
        <Txt numberOfLines={1}>{label}</Txt>
        {detail || changed ? (
          <Txt $variant="caption" numberOfLines={1}>
            {changed ? t('projection.was', { amount: f.money(original, currency) }) : detail}
          </Txt>
        ) : null}
      </Stack>
      <StepPress
        onPress={() => onChange(Math.max(0, value - step))}
        accessibilityRole="button"
        accessibilityLabel={t('projection.decrease', { name: label })}
        testID={testID ? `${testID}-minus` : undefined}
      >
        <Icon name="remove" size={18} />
      </StepPress>
      <Txt
        $bold
        $tone={changed ? 'primary' : 'text'}
        style={{ minWidth: 96 }}
        $align="center"
        onPress={() => onChange(original)}
        accessibilityRole="button"
        accessibilityHint={t('projection.resetHint')}
        testID={testID ? `${testID}-value` : undefined}
      >
        {f.money(value, currency)}
      </Txt>
      <StepPress
        onPress={() => onChange(value + step)}
        accessibilityRole="button"
        accessibilityLabel={t('projection.increase', { name: label })}
        testID={testID ? `${testID}-plus` : undefined}
      >
        <Icon name="add" size={18} />
      </StepPress>
    </Row>
  );
}
