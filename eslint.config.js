import ts from 'typescript-eslint';
export default [
  { ignores: ['**/dist/**', '**/dist-e2e/**', '**/*.d.ts'] },
  ...ts.configs.recommended,
];
