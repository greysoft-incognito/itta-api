import { BaseController } from '@controllers/BaseController'
import { Collection } from '@app/models/Collection'
import CollectionCollection from '../../resources/CollectionCollection'
import CollectionResource from '../../resources/CollectionResource'
import { GenericResource } from 'resora'
import { RequestException, perPage } from '@arkstack/common'

/**
 * CollectionController
 *
 * Curated collections behind `/c/:slug`. Public read (index + show-by-slug);
 * admin curation (create/update/delete) gated upstream by `marketplace.manage`.
 */
export default class CollectionController extends BaseController {
  /** GET /collections — published collections, ordered for display. */
  async index() {
    const items = (
      await Collection.query()
        .where({ published: true })
        .orderBy([{ position: 'asc' }, { createdAt: 'asc' }])
        .get()
    ).all()

    return new CollectionCollection(items).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * GET /admin/collections — every collection (published or not), paged, with
   * `?q=` matching the title or slug. Backs the admin collection picker.
   */
  async adminIndex() {
    const q = this.query.q ? `%${String(this.query.q).trim()}%` : null
    const paginator = await Collection.query()
      .when(q, (query) => query.whereRaw('(title ILIKE ? OR slug ILIKE ?)', [q, q]))
      .orderBy([{ position: 'asc' }, { createdAt: 'asc' }])
      .paginate(perPage(this.query))

    return new CollectionCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /collections/:slug — a single published collection. */
  async show() {
    const collection = await Collection.query()
      .where({ slug: String(this.params.collection), published: true })
      .first()

    if (!collection) throw new RequestException('Collection not found', 404)

    return new CollectionResource(collection).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** POST /admin/collections — create a collection. */
  async store() {
    const data = await this.collectionInput(true)
    const collection = await new Collection().fill(data).save()

    return new CollectionResource(collection)
      .additional({
        status: 'success',
        message: 'Collection created',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /** PATCH /admin/collections/:collection — update by slug. */
  async update() {
    const collection = await Collection.query()
      .where({ slug: String(this.params.collection) })
      .first()

    if (!collection) throw new RequestException('Collection not found', 404)

    await collection.fill(await this.collectionInput(false)).save()

    return new CollectionResource(collection).additional({
      status: 'success',
      message: 'Collection updated',
      code: 200,
    })
  }

  /** DELETE /admin/collections/:collection — delete by slug. */
  async destroy() {
    const collection = await Collection.query()
      .where({ slug: String(this.params.collection) })
      .first()

    if (!collection) throw new RequestException('Collection not found', 404)
    await collection.delete()

    return new GenericResource({ slug: collection.slug }).additional({
      status: 'success',
      message: 'Collection deleted',
      code: 200,
    })
  }

  /** Validated, normalised collection attributes. `slug` required on create. */
  private async collectionInput(creating: boolean): Promise<Record<string, unknown>> {
    const data = await this.validate({
      slug: [creating ? 'required' : 'nullable', 'string'],
      title: [creating ? 'required' : 'nullable', 'string'],
      subtitle: ['nullable', 'string'],
      heroImageUrl: ['nullable', 'string'],
      heroBg: ['nullable', 'string'],
      tagLabel: ['nullable', 'string'],
      tagTone: ['nullable', 'string'],
      feed: ['nullable', 'string'],
      expiresAt: ['nullable', 'string'],
      position: ['nullable', 'integer'],
      published: ['nullable', 'boolean'],
    })
    const body = this.body as { items?: unknown; relatedSlugs?: unknown }
    const out: Record<string, unknown> = {}

    for (const [k, v] of Object.entries(data)) if (v != null) out[k] = v
    if (Array.isArray(body.items)) out.items = body.items

    if (Array.isArray(body.relatedSlugs)) out.relatedSlugs = body.relatedSlugs

    return out
  }
}
