import { CastMap, Model } from 'arkormx'

export type ContentType = 'hero_slide' | 'category' | 'faq' | 'trust_metric'

/**
 * ContentEntry
 *
 * A single piece of remotely-managed landing-page content. `type` groups
 * entries (hero slides, browse categories, FAQs, trust metrics) and `data`
 * holds the kind-specific payload the frontend renders verbatim. Editorial
 * content that changes without an app release lives here; purely structural
 * landing content stays versioned in the app.
 */
export class ContentEntry extends Model {
    protected static table = 'content_entries'

    declare id: string
    declare type: ContentType
    declare slug?: string | null
    declare data: Record<string, unknown>
    declare position: number
    declare active: boolean

    protected override casts: CastMap = {
        data: 'json',
        active: 'boolean',
    }
}
