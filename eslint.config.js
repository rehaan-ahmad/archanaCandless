import ts from 'typescript-eslint';
export default [{ ignores: ['**/dist/**', '**/*.d.ts'] }, ...ts.configs.recommended];
