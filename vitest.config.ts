import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'node',
    env: { DATABASE_URL: '' },
    exclude: ['tests/integration/**'],
    include: ['tests/**/*.{test,spec}.{ts,tsx}'],
  },
});
