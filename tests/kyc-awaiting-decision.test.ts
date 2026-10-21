import { describe, expect, it } from 'vitest'

import { KycVerification } from 'src/app/models/KycVerification'

const verification = (status: string, metadata: Record<string, unknown>) =>
  new KycVerification().fill({ status, metadata } as never)

describe('KycVerification.isAwaitingDecision', () => {
  it('is true once the capture is done and the provider is deciding', () => {
    expect(verification('in_progress', { providerStatus: 'processing' }).isAwaitingDecision()).toBe(
      true,
    )
    expect(
      verification('in_progress', { webhookEvent: 'verification.processing' }).isAwaitingDecision(),
    ).toBe(true)
  })

  it('is false while the person is still capturing, or once decided', () => {
    expect(
      verification('in_progress', { providerStatus: 'document_submitted' }).isAwaitingDecision(),
    ).toBe(false)
    expect(
      verification('in_progress', { webhookEvent: 'verification.started' }).isAwaitingDecision(),
    ).toBe(false)
    expect(verification('approved', { providerStatus: 'processing' }).isAwaitingDecision()).toBe(
      false,
    )
  })
})
