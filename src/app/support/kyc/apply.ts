import { ClientProfile } from '@app/models/ClientProfile'
import { KycProfile } from '@app/models/KycProfile'
import { KycProviderManager } from './KycProviderManager'
import type { KycProviderName, KycSessionPii } from './types'
import { KycVerification } from '@app/models/KycVerification'
import { SellerProfile } from '@app/models/SellerProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from '@app/models/User'

type Profile = ClientProfile | TailorProfile | SellerProfile

// Asset keys a provider uses for the captured selfie/liveness image, in preference order.
const SELFIE_KEYS = ['selfie', 'liveness', 'portrait', 'live_photo', 'face']

/**
 * Apply an APPROVED verification session to the person's KYC tier. Identity sessions
 * grant Tier 1 (person-level, §8.w — written to one canonical profile, then derived
 * everywhere by `personVerifiedIdentity`); address sessions grant Tier 2 on the
 * profile that started the session (business address is profile-specific). A no-op
 * for any non-approved status. Pass `pii` when the caller already holds it (a polled
 * decision carries it) to skip a second provider round-trip.
 */
export async function applyKycDecision(
  user: User,
  verification: KycVerification,
  pii?: KycSessionPii,
): Promise<void> {
  if (verification.status !== 'approved') return

  pii ??= await sessionPii(verification)

  if (verification.step === 'identity') {
    await applyIdentity(user, verification, pii)
  } else if (verification.step === 'address') {
    await applyAddress(user, verification, pii)
  }
}

async function applyIdentity(
  user: User,
  verification: KycVerification,
  pii: KycSessionPii,
): Promise<void> {
  const profile = await targetProfile(
    user,
    verification.metadata?.activeProfileId as string | undefined,
  )
  if (!profile) return

  const kyc = (await profile.kyc().first()) ?? profile.kyc().make()
  const now = new Date().toISOString()

  await kyc
    .fill({
      legalName: legalNameOf(pii) ?? kyc.legalName ?? null,
      dateOfBirth: pii.dateOfBirth ?? kyc.dateOfBirth ?? null,
      nin: pii.documentNumber ?? kyc.nin ?? null,
      ninStatus: 'verified',
      selfieUrl: selfieAsset(verification) ?? kyc.selfieUrl ?? null,
      tier: Math.max(Number(kyc.tier ?? 0), 1) as never,
      status: 'verified',
      verifiedAt: kyc.verifiedAt ?? now,
      submittedAt: kyc.submittedAt ?? now,
      rejectionReason: null,
    } as never)
    .save()
}

/** The person's legal name from the provider's read, tidied for display; null when none was read. */
function legalNameOf(pii: KycSessionPii): string | null {
  const part = (name?: string | null) => withoutNationality(name, pii.nationality)

  return formatPersonName(
    pii.fullName
      ? part(pii.fullName)
      : [part(pii.firstName), pii.lastName].filter(Boolean).join(' '),
  )
}

/**
 * A name part without a trailing nationality code. Some IDs (the NIN slip) print
 * the code right after the given names ("NGOZI, AMAKA NGA"), and readers take it
 * for a name. Only the code read as this person's nationality is dropped.
 */
export function withoutNationality(
  name: string | null | undefined,
  nationality: string | null | undefined,
): string | null {
  if (!name) return null
  const code = nationality?.trim()
  if (!code || !/^[A-Za-z]{2,3}$/.test(code)) return name

  return name.replace(new RegExp(`[\\s,]+${code}\\s*$`, 'i'), '').trim() || name
}

/**
 * Tidy a name read off an ID document. Documents print names in capitals and
 * often separate them with commas ("NGOZI, AMAKA" plus "EZE"), so commas
 * are dropped and an all-capitals name is title-cased, keeping hyphenated and
 * apostrophe'd parts ("ADA-OBI" → "Ada-Obi", "O'NEIL" → "O'Neil"). A name that
 * already mixes cases is kept as printed, since its capitals are deliberate
 * ("McDonald", "de la Cruz").
 */
export function formatPersonName(name: string | null | undefined): string | null {
  const words = (name ?? '').replace(/,/g, ' ').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return null

  const joined = words.join(' ')
  if (joined !== joined.toUpperCase()) return joined

  return joined
    .toLowerCase()
    .replace(
      /(^|[\s'-])(\p{L})/gu,
      (_, before: string, letter: string) => before + letter.toUpperCase(),
    )
}

async function applyAddress(
  user: User,
  verification: KycVerification,
  pii: KycSessionPii,
): Promise<void> {
  const profile = await targetProfile(
    user,
    verification.metadata?.activeProfileId as string | undefined,
  )
  if (!profile) return

  const kyc = (await profile.kyc().first()) ?? profile.kyc().make()
  // Address (Tier 2) requires a verified identity first; skip if the person isn't Tier 1.
  if (Number(kyc.tier ?? 0) < 1) return

  const address = pii.address ?? null
  const now = new Date().toISOString()

  await kyc
    .fill({
      businessAddress: address?.line1 ?? kyc.businessAddress ?? null,
      addressLine1: address?.line1 ?? kyc.addressLine1 ?? null,
      city: address?.city ?? kyc.city ?? null,
      state: address?.state ?? kyc.state ?? null,
      tier: 2 as never,
      status: 'verified',
      // Idempotent under webhook re-delivery: keep the first Tier-2 verification time.
      verifiedAt: Number(kyc.tier ?? 0) >= 2 ? (kyc.verifiedAt ?? now) : now,
    } as never)
    .save()
}

/**
 * The profile a decision applies to: the one that started the session when known and
 * owned, else the person's first existing profile (client → tailor → seller).
 */
async function targetProfile(user: User, activeProfileId?: string | null): Promise<Profile | null> {
  if (activeProfileId) {
    for (const model of [ClientProfile, TailorProfile, SellerProfile]) {
      const owned = await model.query().where({ id: activeProfileId, userId: user.id }).first()
      if (owned) return owned as Profile
    }
  }

  return ((await ClientProfile.query().where({ userId: user.id }).first()) ??
    (await TailorProfile.query().where({ userId: user.id }).first()) ??
    (await SellerProfile.query().where({ userId: user.id }).first()) ??
    null) as Profile | null
}

export async function sessionPii(verification: KycVerification): Promise<KycSessionPii> {
  if (verification.isLocalProvider()) return {}

  try {
    return await KycProviderManager.resolve(verification.provider as KycProviderName).getSessionPii(
      verification.providerSessionId,
    )
  } catch {
    return {}
  }
}

function selfieAsset(verification: KycVerification): string | null {
  const assets = (verification.metadata?.assets ?? {}) as Record<string, string>
  const entries = Object.entries(assets)
  for (const fragment of SELFIE_KEYS) {
    const hit = entries.find(([key, url]) => Boolean(url) && key.toLowerCase().includes(fragment))
    if (hit) return hit[1]
  }

  return null
}
