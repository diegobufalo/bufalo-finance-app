import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';
import * as schema from './schema';

export const DATABASE_NAME = 'bufalo.db';

// Conexão única e síncrona com o SQLite local. `enableChangeListener` permite
// que o useLiveQuery do Drizzle re-renderize as telas quando os dados mudam.
export const sqlite = openDatabaseSync(DATABASE_NAME, {
  enableChangeListener: true,
});

export const db = drizzle(sqlite, { schema });

export type DB = typeof db;
