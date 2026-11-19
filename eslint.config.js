import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

const typeScriptFiles = ['**/*.{ts,tsx,mts,cts}'];
const unusedVariables = {
  argsIgnorePattern: '^_', varsIgnorePattern: '^(_|React$)',
  caughtErrors: 'all', caughtErrorsIgnorePattern: '^_',
};

export default [
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'backups/**', 'test-results/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended.map(config => ({ ...config, files: typeScriptFiles })),
  {
    files: ['**/*.{js,jsx,mjs}', ...typeScriptFiles],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'react-refresh/only-export-components': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-useless-assignment': 'off',
      'preserve-caught-error': 'off',
      'no-useless-catch': 'off',
    },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
  },
  { files: ['**/*.{js,jsx,mjs}'], rules: { 'no-unused-vars': ['error', unusedVariables] } },
  { files: typeScriptFiles, rules: { '@typescript-eslint/no-unused-vars': ['error', unusedVariables] } },
];
