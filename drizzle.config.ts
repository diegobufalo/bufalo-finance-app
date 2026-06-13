import type { Config } from 'drizzle-kit';

export default {
  dialect: 'sqlite',
  driver: 'expo', // gera migrations no formato consumido pelo expo-sqlite
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
} satisfies Config;
