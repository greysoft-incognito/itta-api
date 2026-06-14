/**
 * Measurement zones.
 *
 * The canonical set of body zones a measurement profile can hold, mirroring the
 * frontend (`src/data/measurement-zones.ts`). All values are stored in
 * centimetres; the per-zone min/max are documented sensible ranges used to
 * validate input. Completeness is the share of these zones that are populated.
 */
export interface MeasurementZoneSpec {
    key: string
    label: string
    min: number
    max: number
}

export const MEASUREMENT_ZONES: MeasurementZoneSpec[] = [
    { key: 'shoulder', label: 'Shoulder width', min: 30, max: 65 },
    { key: 'bust', label: 'Bust / chest', min: 60, max: 160 },
    { key: 'waist', label: 'Waist', min: 50, max: 160 },
    { key: 'hip', label: 'Hip', min: 70, max: 180 },
    { key: 'sleeve', label: 'Sleeve length', min: 40, max: 90 },
    { key: 'inseam', label: 'Inseam', min: 50, max: 110 },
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
