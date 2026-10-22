import { CAROUSEL_LINK_TYPES, CarouselLinkType, CarouselSlide } from '@app/models/CarouselSlide'

import { BaseController } from '@controllers/BaseController'
import CarouselSlideCollection from '../../resources/CarouselSlideCollection'
import CarouselSlideResource from '../../resources/CarouselSlideResource'
import { Collection } from '@app/models/Collection'
import { Media } from '@app/models/Media'
import { GenericResource } from 'resora'
import { QueryBuilder } from 'arkormx'
import { RequestException } from '@arkstack/common'

/**
 * CarouselController
 *
 * The home hero carousel. Public read of the slides live right now; admin
 * management (list, create, edit, reorder, delete) gated upstream by
 * `marketplace.manage`, like collections.
 */
export default class CarouselController extends BaseController {
  /** GET /carousel — active slides inside their schedule, in display order. */
  async index() {
    const now = new Date()
    const slides = await CarouselSlide.query()
      .where({ active: true })
      .where((q: QueryBuilder<CarouselSlide>) =>
        q.whereNull('startsAt').orWhere('startsAt', '<=', now),
      )
      .where((q: QueryBuilder<CarouselSlide>) => q.whereNull('endsAt').orWhere('endsAt', '>', now))
      .with('imageMedia')
      .orderBy([{ position: 'asc' }, { createdAt: 'asc' }])
      .get()

    return new CarouselSlideCollection(slides).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /admin/carousel — every slide, including inactive and scheduled ones. */
  async adminIndex() {
    const slides = await CarouselSlide.query()
      .with('imageMedia')
      .orderBy([{ position: 'asc' }, { createdAt: 'asc' }])
      .get()

    return new CarouselSlideCollection(slides).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /admin/carousel/:slide — one slide, for its edit page. */
  async show() {
    const slide = await CarouselSlide.query().findOrFail(String(this.params.slide))

    await slide.load('imageMedia')

    return new CarouselSlideResource(slide).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** POST /admin/carousel — add a slide (appended to the end by default). */
  async store() {
    const data = await this.slideInput(true)
    const last = await CarouselSlide.query().orderBy({ position: 'desc' }).first()
    const slide = await new CarouselSlide()
      .fill({ position: Number(last?.position ?? 0) + 1, ...data })
      .save()

    await this.keepImage(slide.imageMediaId)
    await slide.load('imageMedia')

    return new CarouselSlideResource(slide)
      .additional({ status: 'success', message: 'Slide added', code: 201 })
      .response()
      .setStatusCode(201)
  }

  /** PATCH /admin/carousel/:slide — edit a slide. */
  async update() {
    const slide = await CarouselSlide.query().findOrFail(String(this.params.slide))
    const previousImage = slide.imageMediaId

    await slide.fill(await this.slideInput(false, slide)).save()

    if (slide.imageMediaId !== previousImage) {
      await this.keepImage(slide.imageMediaId)
      await this.releaseImage(previousImage)
    }
    await slide.load('imageMedia')

    return new CarouselSlideResource(slide).additional({
      status: 'success',
      message: 'Slide updated',
      code: 200,
    })
  }

  /** DELETE /admin/carousel/:slide — remove a slide. */
  async destroy() {
    const slide = await CarouselSlide.query().findOrFail(String(this.params.slide))

    await slide.delete()
    await this.releaseImage(slide.imageMediaId)

    return new GenericResource({ id: slide.id }).additional({
      status: 'success',
      message: 'Slide removed',
      code: 200,
    })
  }

  /** PATCH /admin/carousel/reorder — `{ order: [slideId, …] }` in display order. */
  async reorder() {
    const { order } = await this.validate({ order: ['required', 'array'] })

    await CarouselSlide.transaction(async () => {
      let position = 1

      for (const id of order as unknown[]) {
        const slide = await CarouselSlide.query().find(String(id))

        if (!slide) continue
        await slide.fill({ position: position++ }).save()
      }
    })

    return this.adminIndex()
  }

  /** Mark a slide's image as in use, so the sweep of unattached uploads keeps it. */
  private async keepImage(mediaId: string | null | undefined): Promise<void> {
    if (!mediaId) return

    const media = await Media.query().find(mediaId)

    if (media && media.status !== 'attached') await media.fill({ status: 'attached' }).save()
  }

  /** Delete an image (and its file) once no slide uses it any more. */
  private async releaseImage(mediaId: string | null | undefined): Promise<void> {
    if (!mediaId) return

    if (await CarouselSlide.query().where({ imageMediaId: mediaId }).first()) return

    const media = await Media.query().find(mediaId)

    if (media) await media.delete()
  }

  /**
   * Validated slide attributes. On create `imageMediaId` (an uploaded image) is
   * required. The link is
   * checked as a whole: a collection link needs an existing collection slug, a
   * URL link an app path (`/…`) or http(s) URL, and "none" clears the target.
   */
  private async slideInput(
    creating: boolean,
    current?: CarouselSlide,
  ): Promise<Record<string, unknown>> {
    const data = await this.validate({
      title: ['nullable', 'string', 'max:120'],
      subtitle: ['nullable', 'string', 'max:300'],
      tagLabel: ['nullable', 'string', 'max:40'],
      tagTone: ['nullable', 'string', 'max:20'],
      imageMediaId: [creating ? 'required' : 'nullable', 'string'],
      linkType: ['nullable', `in:${CAROUSEL_LINK_TYPES.join(',')}`],
      linkTarget: ['nullable', 'string'],
      position: ['nullable', 'integer', 'min:0'],
      active: ['nullable', 'boolean'],
      startsAt: ['nullable', 'string'],
      endsAt: ['nullable', 'string'],
    })

    // Only the fields the request sent, so a partial update leaves the rest.
    const out: Record<string, unknown> = {}

    for (const key of Object.keys(data)) {
      if (key in this.body) out[key] = data[key as keyof typeof data] ?? null
    }

    if (out.imageMediaId != null) {
      const media = await Media.query().find(String(out.imageMediaId))

      if (!media || !String(media.mimeType ?? '').startsWith('image/')) {
        throw new RequestException('Upload an image for this slide', 422)
      }
    }

    const linkType = (out.linkType ?? current?.linkType ?? 'none') as CarouselLinkType
    const linkTarget = String(
      ('linkTarget' in out ? out.linkTarget : current?.linkTarget) ?? '',
    ).trim()

    if (linkType === 'none') {
      out.linkTarget = null
    } else if (!linkTarget) {
      throw new RequestException('Choose where this slide links to', 422)
    } else if (linkType === 'collection') {
      if (!(await Collection.query().where({ slug: linkTarget }).first())) {
        throw new RequestException(`No collection with the slug "${linkTarget}"`, 422)
      }
      out.linkTarget = linkTarget
    } else {
      if (!/^(\/|https?:\/\/)/.test(linkTarget)) {
        throw new RequestException('Links start with "/" (an app page) or http(s)://', 422)
      }
      out.linkTarget = linkTarget
    }
    out.linkType = linkType

    for (const key of ['startsAt', 'endsAt'] as const) {
      if (!(key in out) || out[key] == null || out[key] === '') continue
      const date = new Date(String(out[key]))

      if (Number.isNaN(date.getTime())) {
        throw new RequestException(`${key} must be a date`, 422)
      }
      out[key] = date
    }

    const startsAt = (out.startsAt ?? current?.startsAt) as Date | null | undefined
    const endsAt = (out.endsAt ?? current?.endsAt) as Date | null | undefined

    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      throw new RequestException('The end must be after the start', 422)
    }

    return out
  }
}
