import { ProfileManager } from '@app/models/ProfileManager'
import type { ProfileManagerScope } from '@app/models/ProfileManager'
import { RequestException } from '@arkstack/common'
import { SellerProfile } from '@app/models/SellerProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from '@app/models/User'
import type { UserRole } from './roles'
import { randomInt } from 'node:crypto'

/** Every permission a management grant can confer. */
export const MANAGER_SCOPES: ProfileManagerScope[] = ['catalog', 'orders', 'inbox', 'payouts']

/** Default scope when none is supplied: full management **without** payout access. */
export const DEFAULT_MANAGER_SCOPE: ProfileManagerScope[] = ['catalog', 'orders', 'inbox']

/**
 * Each manageable profile morph type → its model and the role it confers when a
 * curator acts as it. Tailor ships now; seller is wired but only used once its
 * curator surface lands (P15D tail).
 */
export const MANAGED_PROFILE_TYPES: Record<
  string,
  { role: UserRole; model: typeof TailorProfile | typeof SellerProfile }
> = {
  TailorProfile: { role: 'tailor', model: TailorProfile },
  SellerProfile: { role: 'seller', model: SellerProfile },
}

/** True when the grant's scope includes a given permission. */
export function grantAllows(
  scope: ProfileManagerScope[] | null | undefined,
  perm: ProfileManagerScope,
): boolean {
  return Array.isArray(scope) && scope.includes(perm)
}

// Unambiguous alphabet (no 0/O/1/I) — codes are read aloud / typed by owners.
const CURATION_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** Allocate a unique `CUR-XXXXXX` curation code for a newly provisioned curator. */
export async function generateCurationCode(): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const body = Array.from(
      { length: 6 },
      () => CURATION_ALPHABET[randomInt(CURATION_ALPHABET.length)],
    ).join('')
    const code = `CUR-${body}`

    if (!(await User.query().where({ curationCode: code }).first())) return code
  }

  throw new RequestException('Could not allocate a curation code, please retry', 500)
}

/** Keep only valid scope keys; fall back to the default management set when empty. */
export function sanitizeScope(input: unknown): ProfileManagerScope[] {
  if (!Array.isArray(input)) return [...DEFAULT_MANAGER_SCOPE]
  const cleaned = input.filter((s): s is ProfileManagerScope =>
    MANAGER_SCOPES.includes(s as ProfileManagerScope),
  )

  return cleaned.length ? Array.from(new Set(cleaned)) : [...DEFAULT_MANAGER_SCOPE]
}

/** The active grant a curator holds over a profile (by id, any type), or null. */
export async function activeGrantForProfile(
  managerUserId: string,
  profileId: string,
): Promise<ProfileManager | null> {
  return ProfileManager.query().where({ managerUserId, profileId, status: 'active' }).first()
}

/** The active grant a curator holds over a typed profile, or null. */
export async function activeGrantForType(
  managerUserId: string,
  profileType: string,
  profileId: string,
): Promise<ProfileManager | null> {
  return ProfileManager.query()
    .where({ managerUserId, profileType, profileId, status: 'active' })
    .first()
}

/** Every active grant a curator holds (for listing the profiles they manage). */
export async function activeGrantsForManager(managerUserId: string): Promise<ProfileManager[]> {
  return (
    await ProfileManager.query()
      .where({ managerUserId, status: 'active' })
      .orderBy([{ createdAt: 'desc' }])
      .get()
  ).all()
}

/** Active grants over a profile (for the owner listing who manages it). */
export async function activeGrantsForProfile(
  profileType: string,
  profileId: string,
): Promise<ProfileManager[]> {
  return (
    await ProfileManager.query()
      .where({ profileType, profileId, status: 'active' })
      .with('manager')
      .orderBy([{ createdAt: 'desc' }])
      .get()
  ).all()
}

/**
 * Create or reactivate a management grant — one row per (curator, profile), so
 * re-granting updates the scope/source rather than duplicating.
 */
export async function grantProfileManagement(input: {
  managerUserId: string
  profileType: string
  profileId: string
  scope: ProfileManagerScope[]
  grantedBy: 'admin' | 'owner'
  grantedByUserId: string
}): Promise<ProfileManager> {
  const existing = await ProfileManager.query()
    .where({
      managerUserId: input.managerUserId,
      profileType: input.profileType,
      profileId: input.profileId,
    })
    .first()

  if (existing) {
    return existing
      .fill({
        scope: input.scope,
        grantedBy: input.grantedBy,
        grantedByUserId: input.grantedByUserId,
        status: 'active',
      })
      .save()
  }

  return new ProfileManager().fill({ ...input, status: 'active' }).save()
}

/** Revoke a curator's active grant over a profile. Returns false when none exists. */
export async function revokeProfileManagement(
  managerUserId: string,
  profileId: string,
): Promise<boolean> {
  const grant = await ProfileManager.query()
    .where({ managerUserId, profileId, status: 'active' })
    .first()

  if (!grant) return false

  await grant.fill({ status: 'revoked' }).save()

  return true
}
