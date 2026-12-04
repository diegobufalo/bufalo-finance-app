import * as Sentry from '@sentry/react-native';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

/** Liga o envio de erros ao Sentry só quando o build define EXPO_PUBLIC_SENTRY_DSN. */
export function initSentry() {
  if (!dsn) return;
  Sentry.init({
    dsn,
    // Sem dados pessoais: valores, descrições e nomes de contas nunca saem do aparelho.
    sendDefaultPii: false,
    tracesSampleRate: 0,
    enabled: !__DEV__,
  });
}

export function captureError(error: unknown) {
  if (dsn) Sentry.captureException(error);
  else console.error(error);
}

export const wrapRoot = <P extends Record<string, unknown>>(c: React.ComponentType<P>) =>
  dsn ? Sentry.wrap(c) : c;
