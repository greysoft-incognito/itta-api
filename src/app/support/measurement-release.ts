import {
  MEASUREMENT_ZONES,
  MeasurementZoneGroup,
  completenessOf,
} from 'src/app/support/measurement-zones'

import { ClientProfile } from '@app/models/ClientProfile'
import { DirectSewRequest } from '@app/models/DirectSewRequest'
import { Job } from '@app/models/Job'
import { Measurement } from '@app/models/Measurement'
import { OrderStatus } from '@app/models/Job'

/**
 * Releasing a client's measurements to the tailor who is sewing for them
 * (BACKEND_TODO §8.aa).
 *
 * The product promises "only your booked tailor sees your measurements", so
 * authorisation here is the *working relationship*, never the role: the tailor
 * assigned to one order may read the profile attached to that order and nothing
 * else. A tailor can never enumerate a client's profiles.
 *
 * Access is derived, not granted. There is no grant table to keep in sync and
 * nothing to revoke — the moment an order leaves [[RELEASING_STATUSES]] the read
 * stops answering, which is the auto-expiry the client was promised.
 */

/**
 * Order statuses that still entitle the tailor to the body they are sewing for.
 * `completed` and `cancelled` are deliberately absent: that is the expiry.
 * `disputed` is present because the garment can still be in progress while the
 * parties argue, and a tailor who cannot measure cannot finish or remake.
 */
export const RELEASING_STATUSES: OrderStatus[] = ['active', 'disputed']

export interface ReleasedZoneGroup {
  category: MeasurementZoneGroup
  values: Record<string, number>
}

export interface MissingZone {
  key: string
  label: string
  category: MeasurementZoneGroup
}

export interface ReleasedMeasurements {
  profileLabel: string | null
  unit: 'cm' | 'in'
  completion: number
  /**
   * `snapshot` — the immutable copy taken when the client sent the request, so
   * the tailor sees exactly what was agreed. `live` — the client's current
   * default profile, used on the bid path where no snapshot is captured.
   */
  source: 'snapshot' | 'live'
  capturedAt: string | null
  zones: ReleasedZoneGroup[]
  /** Zones with no value at all — the tailor should chase these specifically. */
  missingZones: MissingZone[]
  /** Zones whose number came from the photo estimator rather than a tape. */
  estimatedZones: string[]
  /**
   * How much the estimator trusted each of those numbers. A `low` reading is a
   * materially stronger warning than `high` to someone about to cut cloth, so
   * it is passed through rather than flattened away.
   */
  estimatedConfidence: Record<string, 'high' | 'low'>
}

/** A coarse view for a tailor still deciding whether to take the work. */
export interface MeasurementSummary {
  profileLabel: string | null
  completion: number
  unit: 'cm' | 'in'
  /** Populated vs total zones per body region — coverage, never a value. */
  coverage: { category: MeasurementZoneGroup; populated: number; total: number }[]
  /** True when every zone the region needs is present. */
  complete: boolean
  estimatedCount: number
}

const GROUPS: MeasurementZoneGroup[] = ['torso', 'arms', 'legs', 'head']

function zonesIn(group: MeasurementZoneGroup) {
  return MEASUREMENT_ZONES.filter((zone) => zone.group === group)
}

function isPopulated(values: Record<string, unknown>, key: string): boolean {
  const value = values[key]

  return typeof value === 'number' && Number.isFinite(value)
}

/**
 * Group a flat `{ zone: cm }` map into the same shape the client writes through
 * `PATCH /measurements/:id/zones`, so the tailor UI can render it with the
 * components that already exist. Empty groups are dropped rather than sent as
 * `{}` — a missing region is reported through `missingZones`.
 */
export function groupZoneValues(values: Record<string, number>): ReleasedZoneGroup[] {
  const groups: ReleasedZoneGroup[] = []

  for (const category of GROUPS) {
    const populated: Record<string, number> = {}

    for (const zone of zonesIn(category)) {
      if (isPopulated(values, zone.key)) populated[zone.key] = values[zone.key]
    }
    if (Object.keys(populated).length) groups.push({ category, values: populated })
  }

  return groups
}

/** Every recognised zone the profile has no number for. */
export function missingZonesIn(values: Record<string, number>): MissingZone[] {
  return MEASUREMENT_ZONES.filter((zone) => !isPopulated(values, zone.key)).map((zone) => ({
    key: zone.key,
    label: zone.label,
    category: zone.group,
  }))
}

/** Coverage per body region, with no values — safe before a tailor commits. */
export function summarize(
  label: string | null,
  values: Record<string, number>,
  unit: 'cm' | 'in',
  estimatedZones: string[],
): MeasurementSummary {
  const coverage = GROUPS.map((category) => {
    const zones = zonesIn(category)

    return {
      category,
      populated: zones.filter((zone) => isPopulated(values, zone.key)).length,
      total: zones.length,
    }
  })

  return {
    profileLabel: label,
    completion: completenessOf(values),
    unit,
    coverage,
    complete: coverage.every((entry) => entry.populated === entry.total),
    estimatedCount: estimatedZones.length,
  }
}

/** Estimated zones, filtered to those that actually carry a value. */
function estimatedIn(
  values: Record<string, number>,
  estimated: Record<string, 'high' | 'low'> | null | undefined,
): Record<string, 'high' | 'low'> {
  return Object.fromEntries(
    Object.entries(estimated ?? {}).filter(([key]) => isPopulated(values, key)),
  )
}

/**
 * The measurements owed to the tailor on this order.
 *
 * Prefers the direct request's immutable snapshot: it is what the client chose
 * to share and what both sides saw when the commission was agreed. Falls back to
 * the client's default profile on the bid path, where nothing is captured at
 * accept time — flagged as `live` so the frontend can say which it is showing.
 *
 * Returns null when the client has no profile at all, which the caller reports
 * as an empty release rather than an error: "the client has not measured yet" is
 * a real answer, not a fault.
 */
export async function measurementsForOrder(order: Job): Promise<ReleasedMeasurements | null> {
  const request = await DirectSewRequest.query().where({ orderId: order.id }).first()

  if (request?.snapshotValues && Object.keys(request.snapshotValues).length) {
    const values = request.snapshotValues as Record<string, number>
    const profile = request.measurementProfileId
      ? await Measurement.query().find(request.measurementProfileId)
      : null

    return {
      profileLabel: request.snapshotLabel ?? null,
      unit: (profile?.unitPreference as 'cm' | 'in') ?? 'cm',
      completion: Number(request.snapshotCompleteness ?? completenessOf(values)),
      source: 'snapshot',
      capturedAt: request.createdAt ? new Date(request.createdAt).toISOString() : null,
      zones: groupZoneValues(values),
      missingZones: missingZonesIn(values),
      estimatedZones: Object.keys(estimatedIn(values, profile?.estimatedZones)),
      estimatedConfidence: estimatedIn(values, profile?.estimatedZones),
    }
  }

  const profile = await defaultProfileForOrder(order)

  return profile ? liveRelease(profile) : null
}

/** A profile's current values in the release shape. */
export function liveRelease(profile: Measurement): ReleasedMeasurements {
  const values = (profile.values ?? {}) as Record<string, number>

  return {
    profileLabel: profile.label ?? null,
    unit: (profile.unitPreference as 'cm' | 'in') ?? 'cm',
    completion: completenessOf(values),
    source: 'live',
    capturedAt: profile.updatedAt ? new Date(profile.updatedAt).toISOString() : null,
    zones: groupZoneValues(values),
    missingZones: missingZonesIn(values),
    estimatedZones: Object.keys(estimatedIn(values, profile.estimatedZones)),
    estimatedConfidence: estimatedIn(values, profile.estimatedZones),
  }
}

/** The order client's default profile, resolved through their client profile. */
export async function defaultProfileForOrder(order: Job): Promise<Measurement | null> {
  if (!order.clientId) return null
  const clientProfile = await ClientProfile.query().find(order.clientId)
  const userId = clientProfile?.userId as string | undefined

  if (!userId) return null

  return Measurement.defaultFor(userId)
}
