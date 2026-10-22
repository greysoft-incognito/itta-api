import { RequestException } from '@arkstack/common'

/**
 * An action needs a KYC tier the acting profile doesn't hold. A 403 whose body
 * carries `reason: 'kyc_required'` and the `requiredTier`, so the app can open its
 * verification prompt instead of only showing the message.
 */
export class KycRequiredException extends RequestException {
  /** Merged into the error response by the error handler. */
  readonly body: { reason: 'kyc_required'; requiredTier: 1 | 2 }

  constructor(message: string, requiredTier: 1 | 2) {
    super(message, 403)
    this.name = 'KycRequiredException'
    this.body = { reason: 'kyc_required', requiredTier }
  }
}
