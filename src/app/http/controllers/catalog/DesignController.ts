import { FEATURE_KEYS, assertWithinQuota, hasFeature } from 'src/app/support/features'
import { engagementScore, sqlLiteral } from 'src/app/support/engagement'
import { promotedSql } from 'src/app/support/placement'
import { hydrateMediaRefs, syncMedia } from 'src/app/support/media'

import { BaseController } from '@controllers/BaseController'
import { DiasporaTags } from 'src/app/support/diaspora'
import { Bind } from 'clear-router/decorators'
import { Catalog } from '@app/models/Catalog'
import { CatalogTag } from 'src/app/support/catalog-tag'
import { Design } from '@app/models/Design'
import DesignCollection from 'src/app/http/resources/DesignCollection'
import DesignResource from 'src/app/http/resources/DesignResource'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from 'src/app/models/User'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

/** Clamp a client-supplied rail size to a sane range. */
function railLimit(value: unknown, fallback: number): number {
  const limit = Number(value)

  return Number.isFinite(limit) && limit > 0 ? Math.min(Math.floor(limit), 24) : fallback
}

/**
 * DesignController
 */
export default class DesignController extends BaseController {
  /**
   * Get all resource from the database
   */
  async index() {
    return this.listing()
  }

  /** GET /tailors/:tailor/designs: a tailor's designs, by tailor-profile id. */
  async forTailor() {
    const profile = await TailorProfile.query()
      .where({ id: String(this.params.tailor) })
      .firstOrFail()

    return this.listing(profile.userId)
  }

  /** Paginated designs matching the query filters, optionally scoped to one owner. */
  private async listing(ownerId?: string) {
    const userId = this.ctx.req.user?.id
    const category = String(this.query.category ?? '').toLowerCase()
    const seasons = DiasporaTags.seasonsFor(this.query.season)
    // The owner browsing their own listings sees archived ones (My listings);
    // public discovery never does.
    const ownerViewing =
      Boolean(userId) &&
      [ownerId, this.query.userId, this.query.providerId].some((owner) => owner === userId)

    const query = Design.query()
      .with('fashionId')
      .when(!ownerViewing, (q) => q.scope('discoverable'))
      .when(category && category !== 'kids', (q) => q.whereIn('audience', [category, 'unisex']))
      .when(category && category === 'kids', (q) => q.where({ audience: 'kids' }))
      .when(this.query.tag, (q) => q.where({ tag: this.query.tag }))
      .when(ownerId, (q) => q.where({ userId: ownerId }))
      .when(this.query.userId, (q) => q.where({ userId: this.query.userId }))
      .when(this.query.providerId, (q) => q.where({ userId: this.query.providerId }))
      .when(this.query.catalogId, (q) => q.where({ catalogId: this.query.catalogId }))
      .when(DiasporaTags.flag(this.query.diaspora), (q) => q.where({ diaspora: true }))
      .when(seasons, (q) => q.whereIn('season', seasons ?? []))
      .when(this.query.search, (q) => q.scope('matching', String(this.query.search)))
      .when(this.query.location, (q) => q.whereKey('location', String(this.query.location)))
      .when(this.query.isBookmarked, (q) =>
        q.whereHas('likes', (lq) => lq.whereKey('userId', userId)),
      )
      // Promoted listings (plan promoted slots) lead the feed.
      .addSelect(`${promotedSql('designs', 'Design')} as "promoted"`)
      .orderBy([{ promoted: 'desc' }, { id: 'asc' }] as never)

    return new DesignCollection(await query.paginate(perPage(this.query))).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * Trending designs for discovery rails, ranked by engagement (sales, likes,
   * reviews). Returns a flat, non-paginated collection. Falls back to a
   * deterministic id order when no design has any engagement yet.
   */
  async trending() {
    const category = String(this.query.category ?? '').toLowerCase()

    const designs = await Design.query()
      .with('fashionId')
      .where({ archived: false })
      .when(category && category !== 'kids', (q) => q.whereIn('audience', [category, 'unisex']))
      .when(category && category === 'kids', (q) => q.where({ audience: 'kids' }))
      .addSelect(`${engagementScore('designs', 'Design', { likeable: true })} as "engagement"`)
      .addSelect(`${promotedSql('designs', 'Design')} as "promoted"`)
      .orderBy([{ promoted: 'desc' }, { engagement: 'desc' }, { id: 'asc' }] as never)
      .limit(railLimit(this.query.limit, 12))
      .get()

    return new DesignCollection(designs).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * Designs related to a given design: those sharing its catalog or tailor
   * rank first, then the next most engaging designs fill the rail. A single
   * affinity-then-engagement ordering keeps the fallback predictable.
   *
   * @param design
   */
  @Bind()
  async related(design: Design) {
    const owner = sqlLiteral(design.userId)
    const affinity = design.catalogId
      ? `(case when "designs"."user_id" = '${owner}' or "designs"."catalog_id" = '${sqlLiteral(design.catalogId)}' then 0 else 1 end)`
      : `(case when "designs"."user_id" = '${owner}' then 0 else 1 end)`

    const designs = await Design.query()
      .with('fashionId')
      .where({ archived: false })
      .whereNot({ id: design.id })
      .addSelect(`${engagementScore('designs', 'Design', { likeable: true })} as "engagement"`)
      .addSelect(`${affinity} as "affinity"`)
      .orderBy([{ affinity: 'asc' }, { engagement: 'desc' }, { id: 'asc' }] as never)
      .limit(railLimit(this.query.limit, 6))
      .get()

    return new DesignCollection(designs).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * Archive (owner-only): hide the design from public discovery while keeping
   * it visible to its owner. Unpublish, not delete.
   *
   * @param design
   */
  @Bind()
  async archive(design: Design) {
    assertOwner(design.userId, this.ctx.req.user!.id)
    if (!design.archived) await design.fill({ archived: true }).save()
    await design.load('fashionId')

    return new DesignResource(design).additional({
      status: 'success',
      message: 'Design archived',
      code: 200,
    })
  }

  /**
   * Restore an archived design to public discovery (owner-only).
   *
   * @param design
   */
  @Bind()
  async unarchive(design: Design) {
    assertOwner(design.userId, this.ctx.req.user!.id)
    if (design.archived) await design.fill({ archived: false }).save()
    await design.load('fashionId')

    return new DesignResource(design).additional({
      status: 'success',
      message: 'Design restored',
      code: 200,
    })
  }

  /**
   * Get a specific resource from the database
   *
   * @param design
   */
  @Bind()
  async show(design: Design) {
    await design.load(['fashionId', 'user.tailorProfile'])

    const viewerId = this.ctx.req.user?.id

    // Count a view when someone other than the owner opens the detail.
    if (viewerId !== design.userId) {
      await design.recordView(viewerId ?? null)
      design.setAttribute('viewCount', await design.viewsCount())
    }
    const locked =
      Boolean(design.isPremium) &&
      viewerId !== design.userId &&
      !(await hasFeature(viewerId, FEATURE_KEYS.PREMIUM_CATALOGS))

    design.setAttribute('locked', locked)
    await hydrateMediaRefs([design], 'Design', 'images', 'imageMedia')

    return new DesignResource(design).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * Create a new resource in the database
   *
   */
  @Bind()
  async create() {
    const data = await this.validate({
      title: ['required', 'string'],
      price: ['required', 'integer', 'min:0', 'max:2147483647'],
      catalogId: ['nullable', 'string'],
      swatch: ['nullable', 'string'],
      imageUrl: ['nullable', 'string'],
      imageRatio: ['nullable', 'numeric'],
      isPremium: ['nullable', 'boolean'],
      audience: ['nullable', 'in:men,women,kids,unisex'],
      targetGender: ['nullable', 'in:female,male,unisex'],
      location: ['nullable', 'string'],
      category: ['nullable', 'string'],
      sizes: ['nullable', 'array'],
      variants: ['nullable', 'array'],
      tag: ['nullable', 'string'],
      description: ['nullable', 'string'],
      images: ['nullable', 'array'],
      ...DiasporaTags.rules,
    })
    const user = this.ctx.req.user as User

    // Live (unarchived) designs count against the tailor plan's listing cap.
    await assertWithinQuota(
      user.id,
      FEATURE_KEYS.LISTINGS,
      'tailor',
      Number(await Design.query().where({ userId: user.id, archived: false }).count()),
      'listings',
    )

    // `images` are uploaded-media ids, attached separately (not a column).
    const { images, diaspora: _, season: __, ...attrs } = data

    this.reconcileGender(attrs)
    Object.assign(attrs, DiasporaTags.resolve(this.body))

    await this.assertCatalogOwnership(data.catalogId, user.id)
    await CatalogTag.assertAvailable(Design, data.tag)

    const design = await Design.transaction(async () => {
      return await user.designs().make(attrs).save()
    })

    await syncMedia({
      attachableType: 'Design',
      attachableId: design.id,
      collection: 'images',
      mediaIds: Array.isArray(images) ? images.map(String) : [],
      ownerId: user.id,
    })
    await design.load('fashionId')
    await hydrateMediaRefs([design], 'Design', 'images', 'imageMedia')

    return new DesignResource(design)
      .additional({
        status: 'success',
        message: 'New design created successfully',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /**
   * Update a specific resource in the database
   *
   * @param design
   */
  @Bind()
  async update(design: Design) {
    assertOwner(design.userId, this.ctx.req.user!.id)

    const data = await this.validate({
      title: ['nullable', 'string'],
      price: ['nullable', 'integer', 'min:0', 'max:2147483647'],
      catalogId: ['nullable', 'string'],
      swatch: ['nullable', 'string'],
      imageUrl: ['nullable', 'string'],
      imageRatio: ['nullable', 'numeric'],
      isPremium: ['nullable', 'boolean'],
      audience: ['nullable', 'in:men,women,kids,unisex'],
      targetGender: ['nullable', 'in:female,male,unisex'],
      location: ['nullable', 'string'],
      category: ['nullable', 'string'],
      sizes: ['nullable', 'array'],
      variants: ['nullable', 'array'],
      tag: ['nullable', 'string'],
      description: ['nullable', 'string'],
      images: ['nullable', 'array'],
      ...DiasporaTags.rules,
    })

    const { images, diaspora: _, season: __, ...attrs } = data

    this.reconcileGender(attrs)
    Object.assign(attrs, DiasporaTags.resolve(this.body, design))

    await this.assertCatalogOwnership(data.catalogId, this.ctx.req.user!.id)
    await CatalogTag.assertAvailable(Design, data.tag, design.id)

    await design.fill(attrs).save()
    // Only reconcile attachments when `images` was supplied (partial updates skip it).
    if (Array.isArray(images)) {
      await syncMedia({
        attachableType: 'Design',
        attachableId: design.id,
        collection: 'images',
        mediaIds: images.map(String),
        ownerId: this.ctx.req.user!.id,
      })
    }
    await design.load('fashionId')
    await hydrateMediaRefs([design], 'Design', 'images', 'imageMedia')

    return new DesignResource(design)
      .additional({
        status: 'success',
        message: 'design updated successfully',
        code: 202,
      })
      .response()
      .setStatusCode(202)
  }

  /**
   * Delete a specific resource from the database
   *
   * @param design  
   */
  @Bind()
  async destroy(design: Design) {
    assertOwner(design.userId, this.ctx.req.user!.id)

    await design.delete()

    return this.ctx.res.status(204).send()
  }

  /**
   * Keep the new `targetGender` and legacy `audience` fields coherent during
   * the transition (BACKEND_TODO §29.x): whichever the client sent fills the
   * other, so discovery (which still filters on `audience`) keeps working.
   */
  private reconcileGender(attrs: Record<string, unknown>): void {
    const genderToAudience: Record<string, string> = {
      female: 'women',
      male: 'men',
      unisex: 'unisex',
    }
    const audienceToGender: Record<string, string> = {
      women: 'female',
      men: 'male',
      kids: 'unisex',
      unisex: 'unisex',
    }

    if (attrs.targetGender && attrs.audience == null) {
      attrs.audience = genderToAudience[attrs.targetGender as string]
    } else if (attrs.audience && attrs.targetGender == null) {
      attrs.targetGender = audienceToGender[attrs.audience as string] ?? null
    }
  }

  /**
   * Ensure a design can only be filed under a catalog the tailor owns.
   */
  private async assertCatalogOwnership(catalogId: string | null | undefined, userId: string) {
    if (!catalogId) return

    const catalog = await Catalog.query().findOrFail(catalogId)

    assertOwner(catalog.userId, userId)
  }
}
