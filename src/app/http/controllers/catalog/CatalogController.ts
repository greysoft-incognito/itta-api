import { FEATURE_KEYS, hasFeature } from 'src/app/support/features'
import { hydrateMedia, hydrateMediaRefs, syncMedia } from 'src/app/support/media'

import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Catalog } from '@app/models/Catalog'
import CatalogCollection from 'src/app/http/resources/CatalogCollection'
import CatalogResource from 'src/app/http/resources/CatalogResource'
import { Design } from '@app/models/Design'
import DesignCollection from 'src/app/http/resources/DesignCollection'
import { HttpContext } from 'clear-router/types/express'
import { RequestException } from '@arkstack/common'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from 'src/app/models/User'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

/**
 * CatalogController
 */
export default class CatalogController extends BaseController {
  /**
   * Get all catalogs from the database
   */
  async index(_ctx: HttpContext) {
    const ownerId = (this.query.userId ?? this.query.providerId) as string | undefined

    return this.listing(ownerId)
  }

  /**
   * List a tailor's catalogs, resolved from the tailor profile id
   */
  async forTailor() {
    const profile = await TailorProfile.query()
      .where({ id: String(this.params.tailor) })
      .firstOrFail()

    return this.listing(profile.userId)
  }

  /**
   * Paginated catalogs, optionally scoped to one owner. The owner sees their
   * archived catalogs; everyone else does not.
   */
  private async listing(ownerId?: string) {
    const userId = this.ctx.req.user?.id
    const ownerViewing = Boolean(userId) && ownerId === userId

    const query = Catalog.query()
      .with('fashionId')
      .withCount('designs')
      .when(!ownerViewing, (q) => q.where({ archived: false }))
      .when(ownerId, (q) => q.where({ userId: ownerId }))
      .when(this.query.visibility, (q) => q.where({ visibility: String(this.query.visibility) }))
      .when(this.query.search, (q) => q.whereFullText(['name'], String(this.query.search)))
      .orderBy({ id: 'asc' })

    // Suppress Design's review-stats aggregate scope: it can't be compiled
    // inside a count of the `designs` relation, and the count doesn't need it.
    const paginator = await Design.withoutGlobalScopes(() => query.paginate(perPage(this.query)))

    await hydrateMedia(paginator.data.all(), 'Catalog', 'previewSwatches', 'previewUrls')

    return new CatalogCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * Get a specific catalog with its designs
   *
   * @param catalog
   */
  @Bind()
  async show(catalog: Catalog) {
    await Design.withoutGlobalScopes(() => catalog.loadCount('designs'))
    await catalog.load(['fashionId', 'user.tailorProfile'])

    // Count a view when someone other than the owner opens the catalog.
    if (this.ctx.req.user?.id !== catalog.userId) {
      await catalog.recordView(this.ctx.req.user?.id ?? null)
      catalog.setAttribute('viewCount', await catalog.viewsCount())
    }

    const locked = await this.isLocked(catalog)

    catalog.setAttribute('locked', locked)
    await hydrateMediaRefs([catalog], 'Catalog', 'previewSwatches', 'previewMedia')

    // Premium catalogs reveal name, preview swatches and design count, but
    // withhold the actual designs from viewers without Itta Plus.
    if (!locked) {
      await catalog.load({
        designs: (q: any) => q.with('fashionId').orderBy({ id: 'asc' }),
      } as never)
    }

    return new CatalogResource(catalog).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * List the designs that belong to a catalog
   *
   * @param catalog
   */
  @Bind()
  async designs(catalog: Catalog) {
    if (await this.isLocked(catalog)) {
      throw new RequestException('This catalog requires Itta Plus', 403)
    }

    const query = Design.query()
      .with('fashionId')
      .where({ catalogId: catalog.id })
      .orderBy({ id: 'asc' })

    return new DesignCollection(await query.paginate(perPage(this.query))).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * A premium catalog is locked for viewers who are neither its owner nor hold
   * the `premium_catalogs` feature flag (granted by an active Itta Plus plan).
   */
  private async isLocked(catalog: Catalog): Promise<boolean> {
    if (catalog.visibility !== 'premium') return false

    const viewerId = this.ctx.req.user?.id

    if (viewerId && viewerId === catalog.userId) return false

    return !(await hasFeature(viewerId, FEATURE_KEYS.PREMIUM_CATALOGS))
  }

  /**
   * Archive (owner-only): hide the catalog from public discovery, keeping it
   * visible to its owner. Unpublish, not delete.
   *
   * @param catalog
   */
  @Bind()
  async archive(catalog: Catalog) {
    assertOwner(catalog.userId, this.ctx.req.user!.id)
    if (!catalog.archived) await catalog.fill({ archived: true }).save()
    await catalog.load('fashionId')

    return new CatalogResource(catalog).additional({
      status: 'success',
      message: 'Catalog archived',
      code: 200,
    })
  }

  /**
   * Restore an archived catalog to public discovery (owner-only).
   *
   * @param catalog
   */
  @Bind()
  async unarchive(catalog: Catalog) {
    assertOwner(catalog.userId, this.ctx.req.user!.id)
    if (catalog.archived) await catalog.fill({ archived: false }).save()
    await catalog.load('fashionId')

    return new CatalogResource(catalog).additional({
      status: 'success',
      message: 'Catalog restored',
      code: 200,
    })
  }

  /**
   * Create a new catalog in the database
   *
   */
  @Bind()
  async create() {
    const data = await this.validate({
      name: ['required', 'string'],
      visibility: ['nullable', 'in:public,premium'],
      previewSwatches: ['nullable', 'array', `max:${Catalog.PHOTO_LIMIT}`],
    })
    const user = this.ctx.req.user as User
    const { previewSwatches, ...attrs } = data

    const catalog = await Catalog.transaction(async () => {
      return await user
        .catalogs()
        .make({
          ...attrs,
          visibility: data.visibility ?? 'public',
        })
        .save()
    })

    await syncMedia({
      attachableType: 'Catalog',
      attachableId: catalog.id,
      collection: 'previewSwatches',
      mediaIds: Array.isArray(previewSwatches) ? previewSwatches.map(String) : [],
      ownerId: user.id,
    })
    await catalog.load('fashionId')
    await hydrateMediaRefs([catalog], 'Catalog', 'previewSwatches', 'previewMedia')

    return new CatalogResource(catalog)
      .additional({
        status: 'success',
        message: 'New catalog created successfully',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /**
   * Update a specific catalog in the database
   *
   * @param catalog
   */
  @Bind()
  async update(catalog: Catalog) {
    assertOwner(catalog.userId, this.ctx.req.user!.id)

    const data = await this.validate({
      name: ['nullable', 'string'],
      visibility: ['nullable', 'in:public,premium'],
      previewSwatches: ['nullable', 'array', `max:${Catalog.PHOTO_LIMIT}`],
    })
    const { previewSwatches, ...attrs } = data

    await catalog.fill(attrs).save()
    if (Array.isArray(previewSwatches)) {
      await syncMedia({
        attachableType: 'Catalog',
        attachableId: catalog.id,
        collection: 'previewSwatches',
        mediaIds: previewSwatches.map(String),
        ownerId: this.ctx.req.user!.id,
      })
    }
    await Design.withoutGlobalScopes(() => catalog.loadCount('designs'))
    await catalog.load('fashionId')
    await hydrateMediaRefs([catalog], 'Catalog', 'previewSwatches', 'previewMedia')

    return new CatalogResource(catalog)
      .additional({
        status: 'success',
        message: 'catalog updated successfully',
        code: 202,
      })
      .response()
      .setStatusCode(202)
  }

  /**
   * Delete a specific catalog from the database
   *
   * @param catalog
   */
  @Bind()
  async destroy(catalog: Catalog) {
    assertOwner(catalog.userId, this.ctx.req.user!.id)

    await catalog.delete()

    return this.ctx.res.status(204).send()
  }
}
