import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import eslintConfigPrettier from 'eslint-config-prettier';

export default tseslint.config(
  // Global ignores
  {
    ignores: ['dist/**', 'node_modules/**'],
  },
  // Core JS settings
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts}'],
    languageOptions: { globals: globals.node },
  },
  // The pages in src/client run in the browser, not Node
  {
    files: ['src/client/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { ...globals.browser, Auth: 'readonly', UI: 'readonly' },
    },
  },
  // Recommended configs
  js.configs.recommended,
  ...tseslint.configs.recommended,
  eslintConfigPrettier,
  // Custom overrides for student skeletons
  {
    rules: {
      '@typescript-eslint/no-unused-vars': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
);
