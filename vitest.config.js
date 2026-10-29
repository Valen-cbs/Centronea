import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'node',
    environmentMatchGlobs: [
      ['tests/ui/**', 'happy-dom'],
      ['tests/components/**', 'happy-dom'],
      ['tests/hooks/**', 'happy-dom'],
    ],
    exclude: ['tests/integration/**'],
    include: ['tests/**/*.{test,spec}.{js,mjs,cjs,ts,jsx,tsx}'],
  },
});
