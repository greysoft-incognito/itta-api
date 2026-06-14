import { Model } from '@arkstack/database'

/**
 * Drop query-injected computed attributes from a model before it is persisted.
 *
 * Traits like Reviewable/Likeable expose read-only aggregates (rating,
 * reviewCount, likesCount, liked) by adding select expressions in a global
 * scope. When such a model is loaded and then saved, those aggregates would be
 * written back as if they were columns — but no column exists. Stripping them in
 * a `saving` hook keeps writes to real columns only.
 */
export function stripComputedAttributes (model: Model, keys: string[]): void {
    const internals = model as unknown as {
        attributes?: Record<string, unknown>
        original?: Record<string, unknown>
        touchedAttributes?: Set<string>
    }

    for (const key of keys) {
        if (internals.attributes) delete internals.attributes[key]
        if (internals.original) delete internals.original[key]
        internals.touchedAttributes?.delete(key)
    }
}
