import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react({ fastRefresh: false })],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    testTimeout: 10000,
    hookTimeout: 10000,
    include: ['src/**/*.{test,spec}.{js,ts,jsx,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      // Gate, not a report: measured 2026-11-29 at 84.94 lines / 77.14 branches /
      // 70.99 functions / 84.94 statements. Ratchet up, never down.
      thresholds: {
        lines: 80,
        branches: 70,
        functions: 70,
        statements: 80,
      },
      exclude: [
        'node_modules/',
        'dist/**',
        'coverage/**',
        'src/test/',
        '**/*.d.ts',
        '**/*.config.*',
        '**/index.tsx',
        'src/App.tsx',
      ],
    },
  },
});
