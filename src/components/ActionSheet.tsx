import { Modal } from 'react-native';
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
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Backdrop onPress={onClose}>
        <Sheet onPress={(e) => e.stopPropagation()}>
          <Handle />
          <Txt $variant="heading" numberOfLines={2}>
            {title}
          </Txt>
          {subtitle ? <Txt $variant="caption">{subtitle}</Txt> : null}
          <SheetList>
            {actions.map((a) => (
              <OptionRow
                key={a.label}
                accessibilityRole="button"
                onPress={() => {
                  onClose();
                  a.onPress();
                }}
              >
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
