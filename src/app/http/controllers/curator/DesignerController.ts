import { BaseController } from '@controllers/BaseController'
import { FashionDesigner } from '@app/models/FashionDesigner'
import FashionDesignerCollection from '../../resources/FashionDesignerCollection'
import FashionDesignerResource from '../../resources/FashionDesignerResource'
import { RequestException, perPage } from '@arkstack/common'

/**
 * Curator/DesignerController
 *
 * The fashion-designer registry a curator attributes submissions to (Phase 15).
 * Read + create only; deduped by case-insensitive name so the dropdown stays
 * clean. Curator-gated.
 */
export default class CuratorDesignerController extends BaseController {
    /** GET /curator/designers?search= — autocomplete the designer picker. */
    async index () {
        const search = this.query.search ? `%${String(this.query.search)}%` : null
        const paginator = await FashionDesigner.query()
            .when(search, (q, term) => q.whereRaw('name ILIKE ?', [term]))
            .orderBy([{ name: 'asc' }])
            .paginate(perPage(this.query))

        return new FashionDesignerCollection(paginator)
            .additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** GET /curator/designers/:designer — a single registry entry. */
    async show () {
        const designer = await FashionDesigner.query().where({ id: String(this.params.designer) }).first()
        if (!designer) throw new RequestException('Designer not found', 404)

        return new FashionDesignerResource(designer)
            .additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** POST /curator/designers — register a designer (idempotent on name, case-insensitive). */
    async store () {
        const data = await this.validate({
            name: ['required', 'string'],
            origin: ['nullable', 'string'],
            bio: ['nullable', 'string'],
        })
        const name = String(data.name).trim()

        const existing = await FashionDesigner.query().whereRaw('lower(name) = lower(?)', [name]).first()
        if (existing) {
            return new FashionDesignerResource(existing)
                .additional({ status: 'success', message: 'OK', code: 200 })
        }

        const designer = await new FashionDesigner().fill({
            name,
            origin: (data.origin as string) ?? null,
            bio: (data.bio as string) ?? null,
            createdByUserId: this.ctx.req.user!.id,
        }).save()

        return new FashionDesignerResource(designer)
            .additional({ status: 'success', message: 'Designer added', code: 201 })
            .response().setStatusCode(201)
    }
}
