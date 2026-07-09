/**
 * Measurement zones.
 *
 * The canonical set of body zones a measurement profile can hold, mirroring the
 * frontend (`src/data/measurement-zones.ts`). All values are stored in
 * centimetres; the per-zone min/max are documented sensible ranges used to
 * validate input. Completeness is the share of these zones that are populated.
 *
 * Zones are grouped by body region (torso / arms / legs / head) — the frontend
 * submits zone writes batched per group, but the group is purely presentational
 * here: validation and storage are keyed on the individual zone.
 */
export type MeasurementZoneGroup = 'torso' | 'arms' | 'legs' | 'head'

export interface MeasurementZoneSpec {
    key: string
    label: string
    group: MeasurementZoneGroup
    min: number
    max: number
}

export const MEASUREMENT_ZONES: MeasurementZoneSpec[] = [
    // ── Torso ──────────────────────────────────────────────────────────
    { key: 'neck', label: 'Neck', group: 'torso', min: 25, max: 55 },
    { key: 'shoulder', label: 'Shoulder width', group: 'torso', min: 30, max: 65 },
    { key: 'across-chest', label: 'Across chest', group: 'torso', min: 25, max: 60 },
    { key: 'across-back', label: 'Across back', group: 'torso', min: 25, max: 60 },
    { key: 'bust', label: 'Bust / chest', group: 'torso', min: 60, max: 160 },
    { key: 'underbust', label: 'Underbust', group: 'torso', min: 50, max: 140 },
    { key: 'waist', label: 'Natural waist', group: 'torso', min: 50, max: 160 },
    { key: 'hip', label: 'Hip', group: 'torso', min: 70, max: 180 },
    { key: 'back-length', label: 'Back length', group: 'torso', min: 30, max: 65 },
    { key: 'front-length', label: 'Front length', group: 'torso', min: 30, max: 65 },

    // ── Arms & hands ───────────────────────────────────────────────────
    { key: 'sleeve', label: 'Sleeve length', group: 'arms', min: 40, max: 95 },
    { key: 'upper-arm', label: 'Upper arm (bicep)', group: 'arms', min: 18, max: 60 },
    { key: 'forearm', label: 'Forearm', group: 'arms', min: 18, max: 45 },
    { key: 'wrist', label: 'Wrist', group: 'arms', min: 12, max: 28 },
    { key: 'hand-length', label: 'Hand length', group: 'arms', min: 14, max: 25 },
    { key: 'hand-circumference', label: 'Hand circumference', group: 'arms', min: 15, max: 30 },

    // ── Legs & feet ────────────────────────────────────────────────────
    { key: 'outseam', label: 'Outseam', group: 'legs', min: 70, max: 130 },
    { key: 'inseam', label: 'Inseam', group: 'legs', min: 50, max: 110 },
    { key: 'rise', label: 'Rise', group: 'legs', min: 20, max: 50 },
    { key: 'thigh', label: 'Thigh', group: 'legs', min: 35, max: 90 },
    { key: 'knee', label: 'Knee', group: 'legs', min: 28, max: 60 },
    { key: 'lower-leg-length', label: 'Lower-leg length', group: 'legs', min: 30, max: 60 },
    { key: 'calf', label: 'Calf', group: 'legs', min: 25, max: 60 },
    { key: 'ankle', label: 'Ankle', group: 'legs', min: 18, max: 40 },
    { key: 'foot-length', label: 'Foot length', group: 'legs', min: 18, max: 32 },

    // ── Head ───────────────────────────────────────────────────────────
    { key: 'head-circumference', label: 'Head circumference', group: 'head', min: 45, max: 70 },
]

export const MEASUREMENT_ZONE_KEYS = MEASUREMENT_ZONES.map(zone => zone.key)

const ZONE_BY_KEY = new Map(MEASUREMENT_ZONES.map(zone => [zone.key, zone]))

export function isMeasurementZone (key: string): boolean {
    return ZONE_BY_KEY.has(key)
}

/**
 * Validate a single zone value (in cm) against its documented range. Unknown
 * zones are rejected.
 */
export function zoneRangeError (key: string, value: number): string | null {
    const zone = ZONE_BY_KEY.get(key)
    if (!zone) return `Unknown measurement zone: ${key}`
    if (!Number.isFinite(value)) return `${zone.label} must be a number`
    if (value < zone.min || value > zone.max) return `${zone.label} must be between ${zone.min} and ${zone.max} cm`

    return null
}

/** Keep only recognised zone keys with finite numeric values. */
export function sanitizeZoneValues (values: Record<string, unknown> | null | undefined): Record<string, number> {
    const result: Record<string, number> = {}
    for (const zone of MEASUREMENT_ZONES) {
        const value = (values ?? {})[zone.key]
        if (typeof value === 'number' && Number.isFinite(value)) result[zone.key] = value
    }

    return result
}

/** Completeness as a 0–100 percentage of populated zones. */
export function completenessOf (values: Record<string, unknown> | null | undefined): number {
    const populated = MEASUREMENT_ZONES.filter(zone => {
        const value = (values ?? {})[zone.key]

        return typeof value === 'number' && Number.isFinite(value)
    }).length

    return Math.round((populated / MEASUREMENT_ZONES.length) * 100)
}
