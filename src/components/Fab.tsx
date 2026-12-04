import { useTranslation } from 'react-i18next';
import { styled } from 'styled-components/native';
import { useAppTheme } from './ThemeProvider';
import { Icon, type IconName } from './ui';

const Button = styled.Pressable<{ $bg: string }>`
  position: absolute;
  right: 20px;
  bottom: 24px;
  width: 56px;
  height: 56px;
  border-radius: 28px;
  align-items: center;
  justify-content: center;
  background-color: ${(p) => p.$bg};
  elevation: 6;
  shadow-color: #000;
  shadow-opacity: 0.2;
  shadow-radius: 6px;
  shadow-offset: 0px 3px;
`;

export function Fab({
  onPress,
  icon = 'add',
  tone = 'primary',
  accessibilityLabel,
  testID,
}: {
  onPress: () => void;
  icon?: IconName;
  tone?: 'primary' | 'income' | 'expense';
  accessibilityLabel?: string;
  testID?: string;
}) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  return (
    <Button
      testID={testID ?? 'fab'}
      onPress={onPress}
      $bg={theme.colors[tone]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? t('a11y.add')}
    >
      <Icon name={icon} size={28} tone="textInverse" />
    </Button>
  );
}
