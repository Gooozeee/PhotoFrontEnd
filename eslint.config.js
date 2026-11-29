import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import prettier from 'eslint-config-prettier';

/**
 * ESLint 9 flat config.
 *
 * Adoption rule (F-01): a rule is an error only if the tree passed it on
 * 2026-11-29, the day the gate was added. Rules the existing tree violates run
 * as `warn` and carry a row in `$KB/Platform/TECH_DEBT.md` with the count and
 * the plan to tighten. F-01 may not edit components or tests, so the fix
 * belongs to a later slice, not to this config.
 */
export default tseslint.config(
  { ignores: ['dist/**', 'coverage/**', 'node_modules/**'] },

  js.configs.recommended,
  tseslint.configs.recommended,
  jsxA11y.flatConfigs.recommended,

  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['**/*.{test,spec}.{ts,tsx}', 'src/test/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.vitest } },
  },
  {
    files: ['*.config.{js,ts}', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },

  {
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      // The plugin's full recommended set, not a hand-picked pair: v7 ships 16
      // rules including the compiler ones, and the gate should see that whole
      // React-bug class.
      ...reactHooks.configs.recommended.rules,

      // TD-30: 4 existing violations (ImageModal, PhotoSearch, AlbumsPage,
      // UploadPage). Missing deps can change effect timing, so it is fixed one
      // file per change with a test, exactly as DELIVERY_GATES.md prescribes.
      'react-hooks/exhaustive-deps': 'warn',

      // TD-28: 4 existing violations (ImageModal, SizeSlider). Fixing means
      // moving constants/HOCs out of component files — out of scope for F-01.
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },

  {
    // TD-26..TD-29, TD-32. Baseline findings, counted by the `npx eslint .` run
    // on 2026-11-29; see docs/plans/2026-11-29-quality-gates/evidence.md.
    rules: {
      '@typescript-eslint/no-unused-vars': 'warn', // TD-26: 13
      '@typescript-eslint/no-explicit-any': 'warn', // TD-27: 6
      'jsx-a11y/no-autofocus': 'warn', // TD-29: 3
      'jsx-a11y/click-events-have-key-events': 'warn', // TD-29: 2
      'jsx-a11y/no-noninteractive-element-interactions': 'warn', // TD-29: 1
      'jsx-a11y/img-redundant-alt': 'warn', // TD-29: 1
      'react-hooks/set-state-in-effect': 'warn', // TD-32: 13
      'react-hooks/preserve-manual-memoization': 'warn', // TD-32: 4
      'react-hooks/immutability': 'warn', // TD-32: 1
    },
  },

  // Must stay last: turns off formatting rules that Prettier owns.
  prettier,
);
