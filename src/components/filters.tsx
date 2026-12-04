import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { styled } from 'styled-components/native';
import { type Period, shiftPeriod, togglePeriodMode } from '@/domain/period';
import { useFormat } from '@/i18n';
import { useAppTheme } from './ThemeProvider';
import { Icon, Row, Txt } from './ui';

const ChipPress = styled.Pressable<{ $active: boolean; $color: string }>`
  padding: ${(p) => p.theme.spacing.sm}px ${(p) => p.theme.spacing.md}px;
  border-radius: ${(p) => p.theme.radius.pill}px;
  border-width: ${StyleSheet.hairlineWidth}px;
  max-width: 160px;
  background-color: ${(p) => (p.$active ? p.$color : p.theme.colors.surface)};
  border-color: ${(p) => (p.$active ? p.$color : p.theme.colors.border)};
`;

export function Chip({
  label,
  active,
  color,
  onPress,
}: {
  label: string;
  active: boolean;
  color?: string | null;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  return (
    <ChipPress
      onPress={onPress}
      $active={active}
      $color={color ?? theme.colors.primary}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Txt $bold $tone={active ? 'textInverse' : 'text'} numberOfLines={1}>
        {label}
      </Txt>
    </ChipPress>
  );
}

const ChipScroll = styled.ScrollView`
  flex-grow: 0;
`;

/** Filtro por conta: "Todas" + uma ficha por conta ativa. */
export function AccountChips({
  accounts,
  value,
  onChange,
}: {
  accounts: { id: string; name: string; color?: string | null }[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <ChipScroll
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8 }}
    >
      <Chip label={t('home.allAccounts')} active={value === null} onPress={() => onChange(null)} />
      {accounts.map((a) => (
        <Chip
          key={a.id}
          label={a.name}
          color={a.color}
          active={value === a.id}
          onPress={() => onChange(a.id)}
        />
      ))}
    </ChipScroll>
  );
}

const Toggle = styled.Pressable`
  flex-direction: row;
  align-items: center;
  gap: ${(p) => p.theme.spacing.xs}px;
  border-width: ${StyleSheet.hairlineWidth}px;
  border-color: ${(p) => p.theme.colors.primary};
  border-radius: ${(p) => p.theme.radius.sm}px;
  padding: ${(p) => p.theme.spacing.xs}px ${(p) => p.theme.spacing.sm}px;
`;

const IconPress = styled.Pressable`
  padding: ${(p) => p.theme.spacing.xs}px;
`;

/** Seletor de mês (‹ Junho de 2026 ›) com a opção de ver tudo, se `allowAll`. */
export function MonthStepper({
  period,
  onChange,
  allowAll = false,
}: {
  period: Period;
  onChange: (p: Period) => void;
  allowAll?: boolean;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const isMonth = period.mode === 'month';
  return (
    <Row $between>
      <Row $gap={12}>
        {isMonth ? (
          <IconPress
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.previousMonth')}
            onPress={() => onChange(shiftPeriod(period, -1))}
          >
            <Icon name="chevron-back" />
          </IconPress>
        ) : null}
        <Txt
          $variant="heading"
          $align="center"
          style={{ minWidth: 150 }}
          accessibilityRole="header"
        >
          {isMonth ? f.monthYear(period.ref) : t('home.allTime')}
        </Txt>
        {isMonth ? (
          <IconPress
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.nextMonth')}
            onPress={() => onChange(shiftPeriod(period, 1))}
          >
            <Icon name="chevron-forward" />
          </IconPress>
        ) : null}
      </Row>
      {allowAll ? (
        <Toggle accessibilityRole="button" onPress={() => onChange(togglePeriodMode(period))}>
          <Icon name={isMonth ? 'infinite-outline' : 'calendar-outline'} size={14} tone="primary" />
          <Txt $variant="caption" $tone="primary" $bold>
            {isMonth ? t('home.seeAll') : t('home.byMonth')}
          </Txt>
        </Toggle>
      ) : null}
    </Row>
  );
}

const SearchWrap = styled.View`
  flex-direction: row;
  align-items: center;
  gap: ${(p) => p.theme.spacing.sm}px;
  min-height: 42px;
  border-radius: ${(p) => p.theme.radius.md}px;
  padding: 0 ${(p) => p.theme.spacing.md}px;
  background-color: ${(p) => p.theme.colors.surface};
`;

const SearchInput = styled.TextInput`
  flex: 1;
  font-size: ${(p) => p.theme.fontSize.body}px;
  color: ${(p) => p.theme.colors.text};
`;

export function SearchField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  return (
    <SearchWrap>
      <Icon name="search" size={18} tone="textSecondary" />
      <SearchInput
        value={value}
        onChangeText={onChange}
        placeholder={t('list.search')}
        placeholderTextColor={theme.colors.textSecondary}
        accessibilityLabel={t('list.search')}
        returnKeyType="search"
        testID="search"
      />
      {value ? (
        <IconPress onPress={() => onChange('')} accessibilityLabel={t('a11y.clearSearch')}>
          <Icon name="close-circle" size={18} tone="textSecondary" />
        </IconPress>
      ) : null}
    </SearchWrap>
  );
}
