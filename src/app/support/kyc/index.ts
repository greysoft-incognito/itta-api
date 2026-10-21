import { ArkycKycProvider } from './providers/ArkycKycProvider'
import { KycProviderManager } from './KycProviderManager'
import { LocalKycProvider } from './providers/LocalKycProvider'

// Register the available providers once, on first import of the KYC subsystem.
KycProviderManager.register('arkyc', () => new ArkycKycProvider())
KycProviderManager.register('local', () => new LocalKycProvider())

export { KycProviderManager } from './KycProviderManager'
export { KycProvider } from './KycProvider'
export { KycProviderException } from './KycProviderException'
export { TERMINAL_KYC_STATUSES, canTransitionKycStatus, normalizeKycStatus } from './status'
export type { KycVerificationStatus } from './status'
export type {
  CreateKycSessionInput,
  KycProviderName,
  KycSession,
  KycSessionDecision,
  KycSessionPii,
  KycVerificationStep,
  KycWebhookEvent,
  KycWebhookSignatureInput,
  KycWebhookSyncResult,
} from './types'

export { registerKycWebhookSync, syncKycWebhook } from './webhook-sync'

// Person-level identity helpers (§8.w) — kept here so existing
// `import … from 'src/app/support/kyc'` call sites resolve unchanged.
export {
  PERSON_IDENTITY_FIELDS,
  carriedIdentity,
  identityVerified,
  kycAutoVerify,
  personProfiles,
  personVerifiedIdentity,
} from './identity'
