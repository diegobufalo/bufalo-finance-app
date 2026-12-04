import { Alert } from 'react-native';
import i18n from '@/i18n';

/** Pede confirmação antes de uma ação destrutiva. */
export function confirmDestructive(
  title: string,
  message: string,
  confirmLabel?: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: i18n.t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
        {
          text: confirmLabel ?? i18n.t('common.delete'),
          style: 'destructive',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** Pergunta se a alteração vale para "só esta" ocorrência ou "esta e as próximas". */
export function chooseScope(kind: 'edit' | 'delete'): Promise<'one' | 'following' | null> {
  return new Promise((resolve) => {
    Alert.alert(
      i18n.t(kind === 'edit' ? 'scope.editTitle' : 'scope.deleteTitle'),
      undefined,
      [
        { text: i18n.t('scope.one'), onPress: () => resolve('one') },
        {
          text: i18n.t('scope.following'),
          style: kind === 'delete' ? 'destructive' : 'default',
          onPress: () => resolve('following'),
        },
        { text: i18n.t('common.cancel'), style: 'cancel', onPress: () => resolve(null) },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}

export function showMessage(title: string, message?: string) {
  Alert.alert(title, message);
}
