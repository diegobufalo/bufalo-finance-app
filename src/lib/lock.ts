import * as LocalAuthentication from 'expo-local-authentication';

/** Há biometria cadastrada ou senha do aparelho para desbloquear? */
export async function canLock(): Promise<boolean> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  return level !== LocalAuthentication.SecurityLevel.NONE;
}

/** Pede biometria, com a senha do aparelho como alternativa. */
export async function authenticate(prompt: string): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: prompt,
    disableDeviceFallback: false,
  });
  return result.success;
}
