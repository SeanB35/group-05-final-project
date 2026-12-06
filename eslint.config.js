import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import eslintConfigPrettier from 'eslint-config-prettier';

export default tseslint.config(
  // Global ignores
  {
    ignores: ['dist/**', 'node_modules/**', 'web/dist/**'],
  },
  // Core JS settings
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts}'],
    languageOptions: { globals: globals.node },
  },
  // The React app in web/ runs in the browser, not Node
  {
    files: ['web/src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
  },
  // Recommended configs
  js.configs.recommended,
  ...tseslint.configs.recommended,
  eslintConfigPrettier,
  // Custom overrides for student skeletons
  {
    rules: {
      // Names starting with _ are unused on purpose, like the 4th argument
      // Express needs to recognize an error handler
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
);
