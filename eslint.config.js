const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettier = require('eslint-plugin-prettier/recommended');

module.exports = defineConfig([
  expoConfig,
  prettier,
  {
    ignores: ['dist/*', '.expo/*', 'src/db/migrations/*', 'coverage/*'],
  },
  {
    // Só src/components importa styled-components; o resto usa esses componentes.
    files: ['app/**', 'src/forms/**', 'src/domain/**', 'src/db/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: ['styled-components', 'styled-components/native'] },
      ],
    },
  },
  {
    // Regras de negócio sem React Native nem banco, para rodar em qualquer lugar (testes, web).
    files: ['src/domain/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['react-native', 'expo-*', '@/db/*', 'drizzle-orm*', 'react'] },
      ],
    },
  },
]);
