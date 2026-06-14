import { Resource } from 'resora'

function initialsOf (name: string | null): string {
    if (!name) return ''

    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(part => part[0]?.toUpperCase() ?? '')
        .join('')
}

/**
 * ProductReviewResource
 *
 * Mirrors the frontend `ProductReview` contract in itta/src/types/domain.ts.
 * `productId` is the reviewable's id (a design/fabric id, or a market listing
 * id for marketplace products); `userName`/`userInitials` come from the author.
 */
export default class ProductReviewResource extends Resource {
    data () {
        const resource = this.resource as { getAttribute?: (key: string) => unknown, body?: string }
        const user = resource.getAttribute?.('user') as { getAttribute?: (key: string) => unknown, name?: string } | undefined
        const userName = (user?.getAttribute?.('name') as string) ?? user?.name ?? null

        return {
            id: this.id,
            productId: this.reviewableId,
            userName,
            userInitials: initialsOf(userName),
            rating: Number(this.rating ?? 0),
            // `body` is a reserved member on the resora Resource, so read it from
            // the underlying record rather than `this.body`.
            body: (resource.getAttribute?.('body') as string) ?? resource.body ?? '',
            createdAt: this.createdAt,
        }
    }
}
