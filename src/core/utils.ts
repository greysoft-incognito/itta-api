import { FashionResourceType } from 'src/types/core'

export const typeCodes: Record<FashionResourceType, string> = {
    user: 'U',
    design: 'D',
    fabric: 'F',
    catalog: 'C',
    sew_post: 'P',
}

/**
 * Normalize a Fashion ID reference to its canonical `ITT-...` string.
 *
 * Accepts a loaded FashionId model (`{ value }`), a raw aliased string from a
 * list query, or null/undefined, so resources do not depend on how the value
 * reached them.
 * 
 * @param value 
 * @returns 
 */
export function resolveFashionId (value: unknown): string | null {
    if (!value) return null
    if (typeof value === 'string') return value
    if (typeof value !== 'object') return null

    const record = value as { value?: string, getAttribute?: (key: string) => unknown }
    const resolved = record.value ?? record.getAttribute?.('value')

    return typeof resolved === 'string' ? resolved : null
}