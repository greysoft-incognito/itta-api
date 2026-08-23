import { FashionResourceType } from 'src/types/core'

export const typeCodes: Record<FashionResourceType, string> = {
    user: 'U',
    design: 'D',
    fabric: 'F',
    catalog: 'C',
    sew_post: 'P',
    ready_made: 'R',
    accessory: 'A',
    // ITT-S-… — the code a rider and a tailor read to each other at handover.
    shipment: 'S',
}

// Stored morph class names whose canonical resource type isn't just a lowercase
// of the class name. Everything else lowercases (Design -> design, etc.).
const morphTypeOverrides: Record<string, FashionResourceType> = {
    SewRequest: 'sew_post',
    sewrequest: 'sew_post',
    DirectSewRequest: 'sew_post',
    directsewrequest: 'sew_post',
    Bid: 'sew_post',
    bid: 'sew_post',
    Job: 'sew_post',
    job: 'sew_post',
    ReadyMadeProduct: 'ready_made',
    readymadeproduct: 'ready_made',
}

/**
 * Map a stored `fashion_ids.resource_type` (the morph class name) to its
 * canonical {@link FashionResourceType}. Used for both allocation (value
 * prefix) and resolution so the two never drift.
 */
export function morphToResourceType (stored: string): FashionResourceType {
    return morphTypeOverrides[stored] ?? (stored.toLowerCase() as FashionResourceType)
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