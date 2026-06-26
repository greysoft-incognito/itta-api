import { Setting } from '@app/models/Setting'

export const PLATFORM_FEE_KEY = 'platform_fee_bps'

/** Default marketplace platform fee (basis points) when unset by admin/env. */
const DEFAULT_PLATFORM_FEE_BPS = 1000

/** Read a raw setting value, or null when unset. */
export async function getSetting (key: string): Promise<string | null> {
    const row = await Setting.query().where({ key }).first()

    return row ? String(row.getAttribute('value')) : null
}

/** Upsert a setting value. */
export async function setSetting (key: string, value: string): Promise<void> {
    const row = await Setting.query().where({ key }).first()
    if (row) await row.fill({ value }).save()
    else await new Setting().fill({ key, value }).save()
}

/**
 * Marketplace platform fee in basis points (1% = 100 bps). Admin-tunable via the
 * `platform_fee_bps` setting; falls back to `PLATFORM_FEE_BPS` env, then 1000 (10%).
 */
export async function platformFeeBps (): Promise<number> {
    const stored = await getSetting(PLATFORM_FEE_KEY)
    if (stored != null && stored !== '') return Number(stored)

    const env = process.env.PLATFORM_FEE_BPS
    return env ? Number(env) : DEFAULT_PLATFORM_FEE_BPS
}

/** Persist the admin-set platform fee (clamped to 0–10000 bps). */
export async function setPlatformFeeBps (bps: number): Promise<number> {
    const clamped = Math.max(0, Math.min(10_000, Math.round(bps)))
    await setSetting(PLATFORM_FEE_KEY, String(clamped))

    return clamped
}
