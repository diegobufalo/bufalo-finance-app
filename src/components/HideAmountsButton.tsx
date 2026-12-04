import { useTranslation } from 'react-i18next';
import { styled } from 'styled-components/native';
import { updateSettings } from '@/db/mutations';
import { useAmountsHidden } from '@/i18n';
import { Icon } from './ui';

const Press = styled.Pressable`
  padding: ${(p) => p.theme.spacing.xs}px ${(p) => p.theme.spacing.md}px;
`;

/** Olho no cabeçalho que mostra ou esconde os valores em dinheiro do app todo. */
export function HideAmountsButton() {
  const { t } = useTranslation();
  const hidden = useAmountsHidden();
  return (
    <Press
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityState={{ checked: hidden }}
      accessibilityLabel={t('a11y.hideAmounts')}
      onPress={() => updateSettings({ hideAmounts: !hidden })}
      testID="toggle-hide-amounts"
    >
      <Icon name={hidden ? 'eye-off-outline' : 'eye-outline'} size={24} />
    </Press>
  );
}
