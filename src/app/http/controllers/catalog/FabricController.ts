import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { CatalogTag } from 'src/app/support/catalog-tag'
import { Fabric } from '@app/models/Fabric'
import FabricCollection from 'src/app/http/resources/FabricCollection'
import FabricResource from 'src/app/http/resources/FabricResource'
import { HttpContext } from 'clear-router/types/express'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

/**
 * FabricController
 */
export default class FabricController extends BaseController {
  /**
   * Get all resource from the database
   */
  async index({ req }: HttpContext) {
    const userId = req.user?.id
    const query = Fabric.query()
      .with(['user', 'fashionId', 'listing'])
      .when(this.query.tag, (q) => q.where({ tag: this.query.tag }))
      .when(this.query.userId, (q) => q.where({ userId: this.query.userId }))
      .when(this.query.providerId, (q) => q.where({ userId: this.query.providerId }))
      .when(this.query.category, (q) => q.where({ category: String(this.query.category) }))
      .when(this.query.search, (q) =>
        q.whereFullText(['name', 'description', 'category', 'tag'], String(this.query.search)),
      )
      .when(this.query.isBookmarked, (q) =>
        q.whereHas('likes', (lq) => lq.whereKey('userId', userId)),
      )
      .orderBy({ id: 'asc' })

    return new FabricCollection(await query.paginate(perPage(this.query))).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * Get a specific resource from the database
   *
   * @param fabric
   */
  @Bind()
  async show(fabric: Fabric) {
    await fabric.load(['fashionId', 'user', 'listing'])

    return new FabricResource(fabric).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * Create a new resource in the database
   *
   * @param req
   */
  async create() {
    const data = await this.validate({
      name: ['required', 'string'],
      tag: ['nullable', 'string'],
      category: ['nullable', 'string'],
      unit: ['nullable', 'string'],
      swatch: ['nullable', 'string'],
      imageUrl: ['nullable', 'string'],
      images: ['nullable', 'array'],
      pricePerUnit: ['nullable', 'integer', 'min:0', 'max:2147483647'],
      sellerLocation: ['nullable', 'string'],
      colorVariants: ['nullable', 'array'],
      tags: ['nullable', 'array'],
      description: ['nullable', 'string'],
    })

    // The tag is the fabric's unique stock code; generate one when it's left out.
    if (data.tag) await CatalogTag.assertAvailable(Fabric, data.tag)
    else data.tag = CatalogTag.generate('FAB')

    const fabric = await Fabric.transaction(async () => {
      return await new Fabric()
        .fill({
          ...data,
          userId: this.ctx.req.user!.id,
        })
        .save()
    })

    await fabric.load(['fashionId', 'user', 'listing'])

    return new FabricResource(fabric)
      .additional({
        status: 'success',
        message: 'New fabric created successfully',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /**
   * Update a specific resource in the database
   *
   * @param fabric
   * @param req
   */
  @Bind()
  async update(fabric: Fabric) {
    assertOwner(fabric.userId, this.ctx.req.user!.id)

    const data = await this.validate({
      name: ['nullable', 'string'],
      tag: ['nullable', 'string'],
      category: ['nullable', 'string'],
      unit: ['nullable', 'string'],
      swatch: ['nullable', 'string'],
      imageUrl: ['nullable', 'string'],
      images: ['nullable', 'array'],
      pricePerUnit: ['nullable', 'integer', 'min:0', 'max:2147483647'],
      sellerLocation: ['nullable', 'string'],
      colorVariants: ['nullable', 'array'],
      tags: ['nullable', 'array'],
      description: ['nullable', 'string'],
    })

    // A fabric always keeps a tag, so a blank one leaves the current tag in place.
    if (data.tag) await CatalogTag.assertAvailable(Fabric, data.tag, fabric.id)
    else delete data.tag

    await fabric.fill(data).save()
    await fabric.load(['fashionId', 'user', 'listing'])

    return new FabricResource(fabric)
      .additional({
        status: 'success',
        message: 'fabric updated successfully',
        code: 202,
      })
      .response()
      .setStatusCode(202)
  }

  /**
   * Delete a specific resource from the database
   *
   * @param fabric
   */
  @Bind()
  async destroy(fabric: Fabric) {
    assertOwner(fabric.userId, this.ctx.req.user!.id)

    await fabric.delete()

    return this.ctx.res.status(204).send()
  }
}
