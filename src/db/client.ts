import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseAsync, openDatabaseSync } from 'expo-sqlite';
import { Platform } from 'react-native';
import * as schema from './schema';

export const DATABASE_NAME = 'bufalo.db';

function connect() {
  // `enableChangeListener` permite que o useLiveQuery do Drizzle re-renderize as telas
  // quando os dados mudam.
  const sqlite = openDatabaseSync(DATABASE_NAME, { enableChangeListener: true });
  return drizzle(sqlite, { schema });
}

export type DB = ReturnType<typeof connect>;

let instance: DB | null = null;

/**
 * Abre a conexão única com o SQLite local. Precisa terminar antes de qualquer uso de `db`.
 * Na web o SQLite roda num worker que carrega de forma assíncrona, e as chamadas síncronas
 * falham até ele ficar pronto; esperar um `openDatabaseAsync` garante isso.
 */
export async function openDatabase(): Promise<DB> {
  if (instance) return instance;
  if (Platform.OS === 'web') await openDatabaseAsync(DATABASE_NAME, { enableChangeListener: true });
  instance = connect();
  return instance;
}

/** Conexão aberta por `openDatabase()`; usar antes disso lança erro. */
export const db = new Proxy({} as DB, {
  get(_, prop) {
    if (!instance) throw new Error('Banco ainda não aberto: chame openDatabase() no início do app');
    const value = Reflect.get(instance, prop, instance);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});
