import { defineConfig } from 'vitest/config'

export default defineConfig({
  oxc: {
    decorator: {
      legacy: true,
      emitDecoratorMetadata: true,
    },
  },
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.{test,spec}.?(c|m)[jt]s?(x)'],
    // Seed the demo population once, in isolation, before any worker starts.
    globalSetup: ['./tests/setup/global-seed.ts'],
    // Tests share one Postgres DB; run files serially so concurrent creates/
    // deletes in different files can't interfere (the suite was flaky otherwise).
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      VERBOSITY: '0',
      QUEUE_CONNECTION: 'sync',
      KYC_PROVIDER: 'local',
      // The sync queue runs notification jobs inline, so a live SMTP host
      // would put real network latency inside a test's timeout. The file
      // transport writes the message to storage/framework/mails instead.
      MAIL_TRANSPORT: 'file',
      // Social sign-in client ids the test tokens are minted for.
      GOOGLE_CLIENT_IDS: 'google-test-client',
      APPLE_CLIENT_IDS: 'ng.itta.test',
      FACEBOOK_APP_ID: 'fb-app',
      FACEBOOK_APP_SECRET: 'fb-secret',
    },
  },
})
