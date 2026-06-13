import * as Crypto from 'expo-crypto';

/** Gera um UUID v4 usando a fonte criptográfica nativa do Expo. */
export function uuid(): string {
  return Crypto.randomUUID();
}
