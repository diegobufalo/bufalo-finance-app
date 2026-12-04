import { useRef } from 'react';
import { Modal, Platform } from 'react-native';
import { Backdrop, Handle, OptionRow, Sheet, SheetList } from './form';
import { Icon, type IconName, type Tone, Txt } from './ui';

export type SheetAction = {
  label: string;
  icon: IconName;
  tone?: Tone;
  onPress: () => void;
};

/** Folha inferior com uma lista de ações; fecha antes de executar a escolhida. */
export function ActionSheet({
  visible,
  title,
  subtitle,
  actions,
  onClose,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  actions: SheetAction[];
  onClose: () => void;
}) {
  // No iOS, um diálogo aberto enquanto a folha ainda está fechando não aparece; lá a ação
  // espera o fim da animação (onDismiss, que só existe no iOS).
  const pending = useRef<(() => void) | null>(null);
  const choose = (action: () => void) => {
    onClose();
    if (Platform.OS === 'ios') pending.current = action;
    else action();
  };
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onDismiss={() => {
        const run = pending.current;
        pending.current = null;
        run?.();
      }}
    >
      <Backdrop onPress={onClose}>
        <Sheet onPress={(e) => e.stopPropagation()}>
          <Handle />
          <Txt $variant="heading" numberOfLines={2}>
            {title}
          </Txt>
          {subtitle ? <Txt $variant="caption">{subtitle}</Txt> : null}
          <SheetList>
            {actions.map((a) => (
              <OptionRow key={a.label} accessibilityRole="button" onPress={() => choose(a.onPress)}>
                <Icon name={a.icon} tone={a.tone ?? 'textSecondary'} />
                <Txt $flex $tone={a.tone}>
                  {a.label}
                </Txt>
              </OptionRow>
            ))}
          </SheetList>
        </Sheet>
      </Backdrop>
    </Modal>
  );
}
