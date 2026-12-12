// Lumen lint gate: correctness rules only (style is not enforced). Run via `npm run lint`.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['game/**', 'node_modules/**', 'deploy/**', 'art/**', 'audio/**', 'foto-model/**', 'tests/**', 'dist/**'] },
  {
    files: ['src/**/*.ts', 'levels/**/*.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    rules: {
      // The engine deliberately uses `any` at Babylon/plugin seams; keep that out of the gate.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      '@typescript-eslint/no-unused-expressions': ['error', { allowShortCircuit: true, allowTernary: true }],
    },
  },
);
