import { BaseController } from '@controllers/BaseController'
import { ContentEntry } from '@app/models/ContentEntry'

/** Maps a stored content type to its key in the response config object. */
const GROUPS: Record<string, string> = {
    hero_slide: 'heroSlides',
    category: 'categories',
    faq: 'faqs',
    trust_metric: 'trustMetrics',
}

/**
 * ContentController
 *
 * Serves remotely-managed landing-page content as a single read-only config
 * document, so the app no longer hard-codes hero slides, browse categories,
 * FAQs, or trust metrics. Each entry's `data` payload is returned verbatim
 * (with its id), grouped and ordered by `position`.
 */
export default class ContentController extends BaseController {
    async index () {
        const entries = await ContentEntry.query()
            .where({ active: true })
            .orderBy([{ type: 'asc' }, { position: 'asc' }, { id: 'asc' }])
            .get()

        const config: Record<string, Array<Record<string, unknown>>> = {
            heroSlides: [],
            categories: [],
            faqs: [],
            trustMetrics: [],
        }

        for (const entry of entries.all()) {
            const group = GROUPS[entry.type as string]
            if (!group) continue
            config[group].push({ id: entry.id, ...(entry.getAttribute('data') as Record<string, unknown>) })
        }

        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: config,
        }
    }
}
