export default () => {
  // The active KYC provider. `local` is the built-in demo verifier (default, for
  // dev/test); set `KYC_PROVIDER=arkyc` in production.
  const provider = env('KYC_PROVIDER', 'local')

  return {
    provider,
    webhook_secret: env('KYC_WEBHOOK_SECRET'),
    // How many attempts a person may make on one step before support review.
    max_attempts_per_step: Number(env('KYC_MAX_ATTEMPTS_PER_STEP', 3)),
    // Cooldown (seconds) before a status read re-polls a still-reviewing session.
    review_poll_seconds: Number(env('KYC_REVIEW_POLL_SECONDS', 5)),
    // Whether GET /me/kyc re-polls unsettled sessions at all. Leave on as the safety
    // net for missed webhooks; turn off to prove decisions arrive by webhook alone.
    // String(): `env()` may already have cast "false" to a boolean.
    reconcile_on_read: String(env('KYC_RECONCILE_ON_READ', 'true')) !== 'false',
    // Per-step provider override (falls back to the active provider).
    identity: { provider: env('KYC_IDENTITY_PROVIDER') || provider },
    address: { provider: env('KYC_ADDRESS_PROVIDER') || provider },
    providers: {
      arkyc: {
        secret_key: env('ARKYC_SECRET_KEY', env('KYC_API_KEY')),
        api_url: env('ARKYC_API_URL', 'https://api.arkyc.toneflix.net'),
        webhook_secret: env('ARKYC_WEBHOOK_SECRET', env('KYC_WEBHOOK_SECRET')),
        // The organization's dashboard (https://app.arkyc.toneflix.net/o/<org-slug>):
        // admin KYC pages link each session there. Unset, sessions show without links.
        dashboard_url: env(
          'ARKYC_DASHBOARD_URL',
          'https://app.arkyc.toneflix.net/o/greysoft-technologies',
        ),
        // Dev convenience: when the server starts behind a tunnel (`ark dev -t`),
        // point the Arkyc webhook endpoint at it. Off unless explicitly enabled.
        // String(): `env()` may already have cast "true" to a boolean.
        webhook_sync: String(env('ARKYC_WEBHOOK_SYNC', 'false')) === 'true',
        // Path of KycWebhookController, appended to the tunnel URL.
        webhook_path: env('ARKYC_WEBHOOK_PATH', '/api/webhooks/kyc'),
        workflow_id: env('ARKYC_WORKFLOW_ID', env('KYC_WORKFLOW_ID')),
        workflows: {
          identity: env(
            'ARKYC_IDENTITY_WORKFLOW_ID',
            env('ARKYC_WORKFLOW_ID', env('KYC_WORKFLOW_ID')),
          ),
          address: env(
            'ARKYC_ADDRESS_WORKFLOW_ID',
            env('ARKYC_WORKFLOW_ID', env('KYC_WORKFLOW_ID')),
          ),
        },
      },
    },
  }
}
