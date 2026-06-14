/**
 * Engagement scoring for trending and related queries.
 *
 * The score is computed in SQL from persisted signals only — sales (soldCount),
 * likes, and reviews — so rankings reflect real activity and degrade predictably
 * when data is sparse (everything scores 0, leaving a deterministic id tiebreak).
 */

/** Escape a value for safe inlining inside a single-quoted SQL literal. */
export function sqlLiteral (value: string): string {
    return value.replace(/'/g, '\'\'')
}

interface EngagementOptions {
    /** Whether the model is Likeable (its likes feed into the score). */
    likeable?: boolean
}

/**
 * Build a SQL expression scoring a row's engagement.
 *
 * @param table       the row's own table (e.g. `designs`)
 * @param morphType   the polymorphic class name stored on the child tables
 *                    (e.g. `Design`), matching how likes/reviews are tagged
 */
export function engagementScore (table: string, morphType: string, options: EngagementOptions = {}): string {
    const type = sqlLiteral(morphType)
    const reviews = `(select count(*) from "product_reviews" where "reviewable_type" = '${type}' and "reviewable_id" = "${table}"."id")`
    const likes = options.likeable
        ? `(select count(*) from "likes" where "likeable_type" = '${type}' and "likeable_id" = "${table}"."id")`
        : '0'

    return `(coalesce("${table}"."sold_count", 0) * 3 + (${likes}) * 2 + ${reviews})`
}
