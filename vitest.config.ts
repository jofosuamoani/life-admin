import { defineConfig } from 'vitest/config';

/**
 * One test run for the whole repo: `npm test` (or `npm run test:watch`).
 * Each workspace is its own project with its own environment.
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'shared',
          root: './shared',
          include: ['src/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'server',
          root: './server',
          include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
          environment: 'node',
          setupFiles: ['./test/setup.ts'],
          // Read by src/config.ts when it's first imported.
          env: {
            NODE_ENV: 'test',
            CLIENT_ORIGIN: 'http://localhost:5173',
            SEED_DEMO_DATA: 'false',
            NOTIFICATIONS: 'false',
            SIGNUP_OPEN: 'true',
            SIGNUP_ALLOWED_EMAILS: '',
            VAPID_PUBLIC_KEY: '',
            VAPID_PRIVATE_KEY: '',
            TRUST_PROXY: '',
            BACKUPS: 'false',
          },
          // Password hashing (scrypt) is deliberately slow.
          testTimeout: 20_000,
        },
      },
      {
        // The React app. Vite's React plugin isn't needed: esbuild compiles JSX (automatic runtime).
        esbuild: { jsx: 'automatic' },
        test: {
          name: 'client',
          root: './client',
          include: ['src/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: ['./src/test/setup.ts'],
        },
      },
    ],
  },
});
