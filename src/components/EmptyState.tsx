import { styled } from 'styled-components/native';
import { Icon, type IconName, Txt } from './ui';

const Wrap = styled.View`
  align-items: center;
  justify-content: center;
  padding: ${(p) => p.theme.spacing.xxl}px ${(p) => p.theme.spacing.lg}px;
  gap: ${(p) => p.theme.spacing.sm}px;
`;

export function EmptyState({
  icon,
  title,
  subtitle,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
}) {
  return (
    <Wrap>
      <Icon name={icon} size={48} tone="textSecondary" />
      <Txt $variant="heading" $align="center">
        {title}
      </Txt>
      {subtitle ? (
        <Txt $variant="caption" $align="center" style={{ maxWidth: 280 }}>
          {subtitle}
        </Txt>
      ) : null}
    </Wrap>
  );
}
