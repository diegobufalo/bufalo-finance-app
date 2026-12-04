import { useTranslation } from 'react-i18next';
import { styled } from 'styled-components/native';
import { intensity, monthGrid } from '@/domain/calendar';
import type { ISODate } from '@/domain/dates';
import { useFormat } from '@/i18n';
import { useAppTheme } from './ThemeProvider';
import { Txt } from './ui';

export type DayMarker = 'due' | 'invoice' | 'contribution';

const Week = styled.View`
  flex-direction: row;
  gap: 4px;
`;

const Cell = styled.Pressable<{ $selected: boolean; $today: boolean }>`
  flex: 1;
  aspect-ratio: 1;
  border-radius: 8px;
  overflow: hidden;
  align-items: center;
  justify-content: center;
  border-width: ${(p) => (p.$selected ? 2 : p.$today ? 1 : 0)}px;
  border-color: ${(p) => (p.$selected ? p.theme.colors.text : p.theme.colors.primary)};
  background-color: ${(p) => p.theme.colors.surface};
`;

const Empty = styled.View`
  flex: 1;
  aspect-ratio: 1;
`;

const Heat = styled.View<{ $level: number }>`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  opacity: ${(p) => p.$level * 0.18};
  background-color: ${(p) => p.theme.colors.expense};
`;

const Dots = styled.View`
  flex-direction: row;
  gap: 2px;
  height: 5px;
  margin-top: 2px;
`;

const Dot = styled.View<{ $color: string }>`
  width: 5px;
  height: 5px;
  border-radius: 3px;
  background-color: ${(p) => p.$color};
`;

/**
 * Grade do mês: a cor de cada dia acompanha o total de saídas (o maior dia do mês é o mais
 * forte) e pontos marcam vencimentos, faturas e aportes.
 */
export function MonthCalendar({
  month,
  currency,
  totals,
  markers,
  today,
  selected,
  onSelect,
}: {
  month: string;
  currency: string;
  totals: ReadonlyMap<ISODate, number>;
  markers: ReadonlyMap<ISODate, ReadonlySet<DayMarker>>;
  today: ISODate;
  selected: ISODate | null;
  onSelect: (d: ISODate) => void;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const theme = useAppTheme();
  const max = Math.max(0, ...totals.values());
  const markerColor: Record<DayMarker, string> = {
    due: theme.colors.warning,
    invoice: theme.colors.transfer,
    contribution: theme.colors.income,
  };
  const weekdays = monthGrid('2026-02')[0].map((d) => f.weekdayShort(d!));
  return (
    <>
      <Week>
        {weekdays.map((w, i) => (
          <Txt key={i} $variant="caption" $align="center" style={{ flex: 1 }}>
            {w}
          </Txt>
        ))}
      </Week>
      {monthGrid(month).map((week, i) => (
        <Week key={i}>
          {week.map((d, j) => {
            if (!d) return <Empty key={j} />;
            const total = totals.get(d) ?? 0;
            const marks = [...(markers.get(d) ?? [])];
            return (
              <Cell
                key={d}
                $selected={d === selected}
                $today={d === today}
                onPress={() => onSelect(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: d === selected }}
                accessibilityLabel={[
                  f.date(d),
                  total ? t('calendar.spent', { amount: f.money(total, currency) }) : null,
                  ...marks.map((m) => t(`calendar.markers.${m}`)),
                ]
                  .filter(Boolean)
                  .join(', ')}
                testID={`day-${d}`}
              >
                <Heat $level={intensity(total, max)} />
                <Txt $bold={d === today}>{Number(d.slice(8))}</Txt>
                <Dots>
                  {marks.map((m) => (
                    <Dot key={m} $color={markerColor[m]} />
                  ))}
                </Dots>
              </Cell>
            );
          })}
        </Week>
      ))}
    </>
  );
}
