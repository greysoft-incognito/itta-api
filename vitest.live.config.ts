import base from './vitest.config'
import { defineConfig } from 'vitest/config'

/**
 * Live suites (`pnpm test:id`) that talk to the REAL provider using the keys in
 * `.env`. Kept out of `pnpm test`: files are named `*.live.ts`, which the base
 * `include` glob never matches, and they need a human at the keyboard.
 *
 * Spread (not `mergeConfig`) so `include`/`globalSetup` replace the base arrays
 * instead of being appended to them.
 */
export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ['tests/live/**/*.live.ts'],
    // The demo seed isn't needed to verify one person against Arkyc.
    globalSetup: [],
    // A person captures their ID and may need to approve a review by hand.
    testTimeout: Number(process.env.KYC_LIVE_TIMEOUT_MINUTES ?? 30) * 60_000,
    hookTimeout: 60_000,
    // Print instructions as they happen instead of after the test settles.
    disableConsoleIntercept: true,
    env: {
      ...base.test?.env,
      KYC_PROVIDER: 'arkyc',
      // Status reads re-poll Arkyc at most this often.
      KYC_REVIEW_POLL_SECONDS: '3',
      // Webhook mode (KYC_LIVE_WEBHOOKS=1, with `pnpm dev -t` tunnelling Arkyc's
      // deliveries in): status reads never poll, so every change must arrive by webhook.
      KYC_RECONCILE_ON_READ: process.env.KYC_LIVE_WEBHOOKS ? 'false' : 'true',
    },
  },
})
