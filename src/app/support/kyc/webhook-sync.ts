import { Hook } from '@arkstack/foundry'
import { Logger } from '@arkstack/common'

import { KycProviderManager } from './KycProviderManager'
import type { KycWebhookSyncResult } from './types'

/**
 * Dev convenience (`ARKYC_WEBHOOK_SYNC=true`): every time the server starts behind
 * a tunnel (`ark dev -t`), point the KYC provider's webhook endpoint at it, so
 * deliveries follow the tunnel's new URL with no dashboard edits.
 */
export function registerKycWebhookSync(): void {
  Hook.on('server:start', {
    tunneled: async ({ tunnelUrl }) => {
      await syncKycWebhook(tunnelUrl)
    },
  })
}

/**
 * Point the active provider's webhook endpoint at `tunnelUrl` + the webhook path.
 * Never throws: a failure is logged and the server carries on. Returns what
 * happened (`null` when disabled or the provider has no managed endpoints).
 */
export async function syncKycWebhook(tunnelUrl: string): Promise<KycWebhookSyncResult | null> {
  if (!config('kyc.providers.arkyc.webhook_sync', false)) return null

  const path = config('kyc.providers.arkyc.webhook_path', '/api/webhooks/kyc')
  const url = `${tunnelUrl.replace(/\/$/, '')}/${String(path).replace(/^\//, '')}`

  try {
    const result = await KycProviderManager.resolve().syncWebhookEndpoint(url)

    // preserveCol (3rd arg): Logger otherwise turns the text before the first ':'
    // into a badge and drops that colon, mangling URLs ("https //…").
    if (result?.action === 'updated') {
      Logger.success(`KYC webhook endpoint now points at ${url}`, false, true)
    } else if (result?.action === 'created') {
      // Shown once, by design: the provider never returns the secret again.
      Logger.warn(
        `Created a KYC webhook endpoint for ${url}. Save its signing secret to keep verifying ` +
          `deliveries (ark dev reloads on .env changes):\n  ARKYC_WEBHOOK_SECRET=${result.secret}`,
        false,
        true,
      )
    }

    return result
  } catch (error) {
    Logger.warn(
      `Could not sync the KYC webhook endpoint: ${error instanceof Error ? error.message : String(error)}`,
      false,
      true,
    )

    return null
  }
}
