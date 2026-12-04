import { useEffect, useState } from 'react';
import { Modal } from 'react-native';
import { styled } from 'styled-components/native';
import { type DialogRequest, registerDialogHost } from './dialogs';
import { Txt } from './ui';

const Backdrop = styled.Pressable`
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: ${(p) => p.theme.spacing.xl}px;
  background-color: ${(p) => p.theme.colors.overlay};
`;

const Box = styled.Pressable`
  width: 100%;
  max-width: 400px;
  gap: ${(p) => p.theme.spacing.sm}px;
  padding: ${(p) => p.theme.spacing.lg}px;
  border-radius: ${(p) => p.theme.radius.lg}px;
  background-color: ${(p) => p.theme.colors.card};
`;

const Choice = styled.Pressable`
  align-items: center;
  padding: ${(p) => p.theme.spacing.md}px;
  border-radius: ${(p) => p.theme.radius.md}px;
  background-color: ${(p) => p.theme.colors.surface};
`;

/**
 * Mostra os diálogos pedidos por `confirmDestructive`, `chooseScope` e `showMessage`.
 * Funciona igual no Android, no iOS e na web (onde o Alert do React Native não aparece).
 */
export function DialogHost() {
  const [request, setRequest] = useState<DialogRequest | null>(null);

  useEffect(
    () =>
      registerDialogHost((r) =>
        setRequest((cur) => {
          // Um diálogo novo substitui o aberto, que conta como dispensado.
          cur?.resolve(null);
          return r;
        }),
      ),
    [],
  );

  const close = (value: string | null) => {
    request?.resolve(value);
    setRequest(null);
  };

  return (
    <Modal
      visible={request !== null}
      transparent
      animationType="fade"
      onRequestClose={() => close(null)}
    >
      <Backdrop onPress={() => close(null)}>
        <Box onPress={(e) => e.stopPropagation()} accessibilityViewIsModal>
          <Txt $variant="heading" accessibilityRole="header">
            {request?.title}
          </Txt>
          {request?.message ? <Txt>{request.message}</Txt> : null}
          {request?.buttons.map((b) => (
            <Choice
              key={b.value}
              testID={`dialog-${b.value}`}
              accessibilityRole="button"
              onPress={() => close(b.value)}
            >
              <Txt
                $bold={b.style !== 'cancel'}
                $tone={
                  b.style === 'destructive'
                    ? 'expense'
                    : b.style === 'cancel'
                      ? 'textSecondary'
                      : 'primary'
                }
              >
                {b.label}
              </Txt>
            </Choice>
          ))}
        </Box>
      </Backdrop>
    </Modal>
  );
}
