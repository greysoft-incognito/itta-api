import { DirectSewRequest } from '@app/models/DirectSewRequest'
import { Design } from '@app/models/Design'
import { Fabric } from '@app/models/Fabric'
import { FashionId } from '@app/models/FashionId'
import { Job } from '@app/models/Job'
import { SewRequest } from '@app/models/SewRequest'
import { StyleEventStyle } from '@app/models/StyleEventStyle'
import { attachedMediaUrlsForMany } from './media'
import { morphToResourceType } from 'src/core/utils'

export interface RequestedDesign {
  id: string | null
  title: string | null
  imageUrl: string | null
}

/**
 * RequestedDesigns
 *
 * Resolves what a client asked to have sewn (a Style Day style, a tailor's
 * design, a Fashion ID or reference photos) to a name and picture, for direct
 * sew requests and the orders that came from them. Lookups are batched.
 */
export class RequestedDesigns {
  /** Media collection holding a direct request's reference photos. */
  static readonly PHOTO_COLLECTION = 'photos'

  /** Set `design` on each request to its {@link RequestedDesign}, or null. */
  static async hydrateRequests(requests: DirectSewRequest[]): Promise<void> {
    const designs = await this.forRequests(requests)

    for (const request of requests) {
      request.setAttribute('design', designs.get(request.id) ?? null)
    }
  }

  /** Set `imageUrl` on each order to the picture of the requested piece, or null. */
  static async hydrateOrders(orders: Job[]): Promise<void> {
    const orderIds = orders.map((order) => order.id)
    const postIds = this.unique(orders.map((order) => order.postId))
    const requests = orderIds.length
      ? (await DirectSewRequest.query().whereIn('orderId', orderIds).get()).all()
      : []

    const [designs, postImages] = await Promise.all([
      this.forRequests(requests),
      this.imagesForPosts(postIds),
    ])
    const requestImages = new Map(
      requests.map((request) => [request.orderId, designs.get(request.id)?.imageUrl]),
    )

    for (const order of orders) {
      const image = requestImages.get(order.id) ?? postImages.get(String(order.postId))

      order.setAttribute('imageUrl', image ?? null)
    }
  }

  /** The design one request asks for, or null when it names none. */
  static async forRequest(request: DirectSewRequest): Promise<RequestedDesign | null> {
    return (await this.forRequests([request])).get(request.id) ?? null
  }

  private static async forRequests(
    requests: DirectSewRequest[],
  ): Promise<Map<string, RequestedDesign>> {
    const references = requests.map((request) => request.designReference)

    const [styles, designs, tagged, photos] = await Promise.all([
      this.eventStyles(this.unique(requests.map((request) => request.styleEvent?.styleId))),
      this.designs(this.unique(references.map((reference) => reference?.designId))),
      this.byFashionId(this.unique(references.map((reference) => reference?.fashionId))),
      attachedMediaUrlsForMany(
        'DirectSewRequest',
        requests.map((request) => request.id),
        this.PHOTO_COLLECTION,
      ),
    ])
    const resolved = new Map<string, RequestedDesign>()

    for (const request of requests) {
      const { designId, fashionId } = request.designReference ?? {}
      const photo = photos.get(request.id)?.[0]
      const design =
        styles.get(String(request.styleEvent?.styleId)) ??
        designs.get(String(designId)) ??
        tagged.get(this.normalize(fashionId)) ??
        (photo ? { id: null, title: null, imageUrl: photo } : null)

      if (design) resolved.set(request.id, design)
    }

    return resolved
  }

  private static async eventStyles(ids: string[]): Promise<Map<string, RequestedDesign>> {
    if (!ids.length) return new Map()

    const styles = (await StyleEventStyle.query().whereIn('id', ids).get()).all()

    return new Map(
      styles.map((style) => [
        style.id,
        { id: style.designId, title: style.title, imageUrl: style.imageUrl },
      ]),
    )
  }

  private static async designs(ids: string[]): Promise<Map<string, RequestedDesign>> {
    if (!ids.length) return new Map()

    const designs = (await Design.query().whereIn('id', ids).get()).all()
    const galleries = await attachedMediaUrlsForMany('Design', ids, 'images')

    return new Map(
      designs.map((design) => [
        design.id,
        {
          id: design.id,
          title: design.title,
          imageUrl: galleries.get(design.id)?.[0] ?? design.images?.[0] ?? design.imageUrl ?? null,
        },
      ]),
    )
  }

  private static async fabrics(ids: string[]): Promise<Map<string, RequestedDesign>> {
    if (!ids.length) return new Map()

    const fabrics = (await Fabric.query().whereIn('id', ids).get()).all()

    return new Map(
      fabrics.map((fabric) => [
        fabric.id,
        {
          id: null,
          title: fabric.name,
          imageUrl: fabric.images?.[0] ?? fabric.imageUrl ?? null,
        },
      ]),
    )
  }

  /** Designs and fabrics by their Fashion ID value. */
  private static async byFashionId(values: string[]): Promise<Map<string, RequestedDesign>> {
    if (!values.length) return new Map()

    const codes = (
      await FashionId.query()
        .whereIn(
          'value',
          values.map((value) => this.normalize(value)),
        )
        .get()
    ).all()
    const idsOf = (type: string) =>
      codes
        .filter((code) => morphToResourceType(code.resourceType) === type)
        .map((code) => code.resourceId)

    const [designs, fabrics] = await Promise.all([
      this.designs(idsOf('design')),
      this.fabrics(idsOf('fabric')),
    ])
    const resolved = new Map<string, RequestedDesign>()

    for (const code of codes) {
      const item = designs.get(code.resourceId) ?? fabrics.get(code.resourceId)

      if (item) resolved.set(code.value, item)
    }

    return resolved
  }

  /** The lead picture of each sew post: its first photo, else its first tagged style's. */
  private static async imagesForPosts(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map()

    const posts = (await SewRequest.query().whereIn('id', ids).get()).all()
    const [uploads, tagged] = await Promise.all([
      attachedMediaUrlsForMany('SewRequest', ids, 'images'),
      this.byFashionId(this.unique(posts.flatMap((post) => post.taggedStyleIds ?? []))),
    ])
    const images = new Map<string, string>()

    for (const post of posts) {
      const styleImage = (post.taggedStyleIds ?? [])
        .map((value) => tagged.get(this.normalize(value))?.imageUrl)
        .find(Boolean)
      const image = uploads.get(post.id)?.[0] ?? post.images?.[0] ?? styleImage

      if (image) images.set(post.id, image)
    }

    return images
  }

  private static normalize(value: string | undefined): string {
    return String(value ?? '')
      .trim()
      .toUpperCase()
  }

  private static unique(values: (string | null | undefined)[]): string[] {
    return [...new Set(values.filter((value): value is string => Boolean(value)))]
  }
}
