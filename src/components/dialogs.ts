import { Alert } from 'react-native';
import i18n from '@/i18n';

export type DialogButton = {
  label: string;
  value: string;
  style?: 'default' | 'cancel' | 'destructive';
};

export type DialogRequest = {
  title: string;
  message?: string;
  buttons: DialogButton[];
  /** Valor do botão escolhido, ou null se o diálogo foi dispensado. */
  resolve: (value: string | null) => void;
};

type Host = (request: DialogRequest) => void;

// Hosts montados (`DialogHost`), do mais antigo para o mais novo. O mais novo mostra o
// diálogo: um formulário aberto como modal monta o próprio host, porque um diálogo do host
// da raiz ficaria atrás dele no iOS.
const hosts: Host[] = [];

export function registerDialogHost(host: Host): () => void {
  hosts.push(host);
  return () => {
    const i = hosts.lastIndexOf(host);
    if (i >= 0) hosts.splice(i, 1);
  };
}

function ask(title: string, message: string | undefined, buttons: DialogButton[]) {
  return new Promise<string | null>((resolve) => {
    const host = hosts[hosts.length - 1];
    if (host) {
      host({ title, message, buttons, resolve });
      return;
    }
    // Sem host montado (ex.: testes), usa o alerta nativo.
    Alert.alert(
      title,
      message,
      buttons.map((b) => ({ text: b.label, style: b.style, onPress: () => resolve(b.value) })),
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}

/** Pede confirmação antes de uma ação destrutiva. */
export async function confirmDestructive(
  title: string,
  message: string,
  confirmLabel?: string,
): Promise<boolean> {
  const v = await ask(title, message, [
    { label: confirmLabel ?? i18n.t('common.delete'), value: 'ok', style: 'destructive' },
    { label: i18n.t('common.cancel'), value: 'cancel', style: 'cancel' },
  ]);
  return v === 'ok';
}

/**
 * Pergunta se a alteração vale para "só esta" ocorrência ou "esta e as próximas". Com
 * `withAll` (parcelas de uma compra), oferece também "a compra toda".
 */
export async function chooseScope(kind: 'edit' | 'delete'): Promise<'one' | 'following' | null>;
export async function chooseScope(
  kind: 'edit' | 'delete',
  withAll: true,
): Promise<'one' | 'following' | 'all' | null>;
export async function chooseScope(
  kind: 'edit' | 'delete',
  withAll = false,
): Promise<'one' | 'following' | 'all' | null> {
  const style = kind === 'delete' ? 'destructive' : 'default';
  const v = await ask(
    i18n.t(kind === 'edit' ? 'scope.editTitle' : 'scope.deleteTitle'),
    undefined,
    [
      { label: i18n.t('scope.one'), value: 'one' },
      { label: i18n.t('scope.following'), value: 'following', style },
      ...(withAll ? [{ label: i18n.t('scope.all'), value: 'all', style } as const] : []),
      { label: i18n.t('common.cancel'), value: 'cancel', style: 'cancel' },
    ],
  );
  return v === 'one' || v === 'following' || (withAll && v === 'all') ? v : null;
}

export function showMessage(title: string, message?: string) {
  void ask(title, message, [{ label: i18n.t('common.ok'), value: 'ok', style: 'cancel' }]);
}
