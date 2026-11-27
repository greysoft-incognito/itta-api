import { AccountRequest } from '@app/models/AccountRequest'
import { Activity } from '@app/models/Activity'
import { Address } from '@app/models/Address'
import { Entitlement } from '@app/models/Entitlement'
import { Hash } from '@arkstack/common'
import { Measurement } from '@app/models/Measurement'
import { MeasurementGrant } from '@app/models/MeasurementGrant'
import { MeasurementLinkCode } from '@app/models/MeasurementLinkCode'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import { NotificationPreference } from '@app/models/NotificationPreference'
import { PersonalAccessToken } from '@app/models/PersonalAccessToken'
import { Referral } from '@app/models/Referral'
import { Storage } from '@arkstack/filesystem'
import { User } from '@app/models/User'
import { UserNotification } from '@app/models/UserNotification'
import { UserPreference } from '@app/models/UserPreference'
import { randomUUID } from 'node:crypto'

const DAY_MS = 86_400_000

/** A generated export stays downloadable for this long, then its file is purged. */
export const EXPORT_RETENTION_DAYS = 7
/** Exports live on a private disk; the download is served through an authenticated route. */
export const EXPORT_DISK = 'local'

function exportKey(userId: string, requestId: string): string {
  return `exports/${userId}/${requestId}.json`
}

/** Assemble a user's portable data into a plain object (PII included, secrets excluded). */
async function collectUserData(userId: string): Promise<Record<string, unknown>> {
  const user = await User.query().find(userId)
  const [preferences, addresses, measurements, orders, referrals] = await Promise.all([
    UserPreference.query().where({ userId }).first(),
    Address.query().where({ userId }).get(),
    Measurement.query().where({ userId }).get(),
    MarketplaceOrder.query().where({ buyerId: userId }).with(['lines']).get(),
    Referral.query().where({ referrerId: userId }).get(),
  ])

  return {
    exportedAt: new Date().toISOString(),
    account: user
      ? {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          phone: user.phone,
          role: user.role,
        }
      : null,
    preferences: preferences?.toObject() ?? null,
    addresses: addresses.all().map((a) => a.toObject()),
    measurements: measurements.all().map((m) => m.toObject()),
    orders: orders.all().map((o) => o.toObject()),
    referrals: referrals.all().map((r) => r.toObject()),
  }
}

/**
 * Generate any pending data exports: collect the user's data, write it to the
 * private export disk, and mark the request `ready` with the stored object key.
 * Idempotent — only `pending` requests are picked up. Returns how many ran.
 */
export async function processDataExports(
  now: number = Date.now(),
  onlyUserId?: string,
): Promise<number> {
  const pending = await AccountRequest.query()
    .where({ type: 'data-export', status: 'pending' })
    .when(onlyUserId, (q) => q.where({ userId: onlyUserId }))
    .get()

  for (const request of pending.all()) {
    const key = exportKey(request.userId, request.id)
    const payload = await collectUserData(request.userId)

    await Storage.disk(EXPORT_DISK).put(key, JSON.stringify(payload, null, 2))

    await request
      .fill({
        status: 'ready',
        downloadUrl: key,
        completedAt: new Date(now).toISOString(),
      })
      .save()
  }

  return pending.all().length
}

/**
 * Retention: expire `ready` exports older than {@link EXPORT_RETENTION_DAYS},
 * deleting the stored file and clearing the link. Returns how many expired.
 */
export async function expireOldExports(now: number = Date.now()): Promise<number> {
  const cutoff = new Date(now - EXPORT_RETENTION_DAYS * DAY_MS).toISOString()
  const stale = await AccountRequest.query()
    .where({ type: 'data-export', status: 'ready' })
    .whereBetween('completedAt', [new Date(0).toISOString(), cutoff])
    .get()

  for (const request of stale.all()) {
    if (request.downloadUrl)
      await Storage.disk(EXPORT_DISK)
        .delete(request.downloadUrl)
        .catch(() => undefined)
    await request.fill({ status: 'expired', downloadUrl: null }).save()
  }

  return stale.all().length
}

/**
 * Execute deletions whose grace window has elapsed: purge each user, then mark
 * the request `completed`. Returns how many were executed.
 */
export async function executeScheduledDeletions(now: number = Date.now()): Promise<number> {
  const due = await AccountRequest.query()
    .where({ type: 'account-deletion', status: 'pending' })
    .whereBetween('scheduledFor', [new Date(0).toISOString(), new Date(now).toISOString()])
    .get()

  for (const request of due.all()) {
    await purgeUser(request.userId)
    await request.fill({ status: 'completed', completedAt: new Date(now).toISOString() }).save()
  }

  return due.all().length
}

/**
 * Right-to-erasure purge: delete the user's strictly-personal records and revoke
 * sessions, then anonymize the account row. Transactional and counterparty-safe
 * — orders, referrals, and reviews are retained but no longer carry PII.
 */
export async function purgeUser(userId: string): Promise<void> {
  await User.transaction(async () => {
    await Promise.all([
      Address.query().where({ userId }).delete(),
      MeasurementGrant.query().where({ userId }).delete(),
      MeasurementLinkCode.query().where({ userId }).delete(),
      Measurement.query().where({ userId }).delete(),
      UserPreference.query().where({ userId }).delete(),
      NotificationPreference.query().where({ userId }).delete(),
      UserNotification.query().where({ userId }).delete(),
      Activity.query().where({ userId }).delete(),
      Entitlement.query().where({ userId }).delete(),
      PersonalAccessToken.query().where({ userId }).delete(),
    ])

    const user = await User.query().find(userId)

    if (user) {
      await user
        .fill({
          firstName: 'Deleted',
          lastName: 'User',
          email: `deleted+${userId}@itta.invalid`,
          phone: null as never,
          emailVerifiedAt: null as never,
          phoneVerifiedAt: null as never,
          password: await Hash.make(randomUUID()),
        })
        .save()
    }
  })
}
