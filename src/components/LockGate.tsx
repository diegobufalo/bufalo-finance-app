import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';
import { styled } from 'styled-components/native';
import { authenticate } from '@/lib/lock';
import { PrimaryButton } from './form';
import { Icon, Txt } from './ui';

const Overlay = styled.View`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  align-items: center;
  justify-content: center;
  gap: ${(p) => p.theme.spacing.lg}px;
  padding: ${(p) => p.theme.spacing.xl}px;
  background-color: ${(p) => p.theme.colors.background};
`;

/**
 * Cobre o app até a biometria (ou senha do aparelho) ser confirmada, ao abrir e sempre que
 * o app volta do segundo plano.
 */
export function LockGate({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const [locked, setLocked] = useState(enabled);
  const prompting = useRef(false);

  const unlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    try {
      if (await authenticate(t('lock.prompt'))) setLocked(false);
    } finally {
      prompting.current = false;
    }
  }, [t]);

  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') setLocked(true);
      if (state === 'active' && locked) unlock();
    });
    return () => sub.remove();
  }, [enabled, locked, unlock]);

  useEffect(() => {
    if (enabled && locked) unlock();
    // Só ao montar: depois, quem pede o desbloqueio é a volta do segundo plano ou o botão.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showLock = enabled && locked;

  return (
    <>
      {children}
      {showLock ? (
        <Overlay accessibilityViewIsModal>
          <Icon name="lock-closed" size={48} tone="primary" />
          <Txt $variant="heading" $align="center">
            {t('lock.title')}
          </Txt>
          <PrimaryButton title={t('lock.unlock')} onPress={unlock} />
        </Overlay>
      ) : null}
    </>
  );
}
