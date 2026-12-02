import { LengthAwarePaginator, Model, QueryBuilder } from 'arkormx'

import { ClientProfile } from '@app/models/ClientProfile'
import { Design } from '@app/models/Design'
import DesignCollection from 'src/app/http/resources/DesignCollection'
import { MarketListing } from '@app/models/MarketListing'
import MarketProductCollection from 'src/app/http/resources/MarketProductCollection'
import PublicClientProfileCollection from 'src/app/http/resources/PublicClientProfileCollection'
import PublicSellerProfileCollection from 'src/app/http/resources/PublicSellerProfileCollection'
import PublicTailorProfileCollection from 'src/app/http/resources/PublicTailorProfileCollection'
import { ResourceCollection } from 'resora'
import { SellerProfile } from '@app/models/SellerProfile'
import { SewRequest } from '@app/models/SewRequest'
import SewRequestCollection from 'src/app/http/resources/SewRequestCollection'
import { TailorProfile } from '@app/models/TailorProfile'
import { hydrateMedia } from 'src/app/support/media'
import { hydratePostAuthorAvatars } from 'src/app/support/sew-posts'
import { placementLevelSql, promotedSql } from 'src/app/support/placement'

export const SEARCH_TYPES = [
  'tailors',
  'sellers',
  'clients',
  'designs',
  'products',
  'posts',
] as const

export type SearchType = (typeof SEARCH_TYPES)[number]

export type AudienceGender = 'female' | 'male'

export interface SearchOptions {
  term: string
  types: SearchType[]
  page: number
  perPage: number
  viewerId?: string
  gender?: AudienceGender
}

type AnyQuery = QueryBuilder<any>

interface SearchGroup {
  query(options: SearchOptions): AnyQuery | Promise<AnyQuery>
  collection: new (resource: LengthAwarePaginator<any>) => ResourceCollection
  hydrate?(rows: Model[]): Promise<void>
}

const PROFILE_RELATIONS = ['user.fashionId', 'user.entitlements', 'avatarMedia']

/** Items aimed at the viewer's audience: untagged and unisex items always qualify. */
function forAudience(query: AnyQuery, gender?: AudienceGender): AnyQuery {
  if (!gender) return query

  return query.whereRaw(`("target_gender" IS NULL OR "target_gender" IN (?, 'unisex'))`, [gender])
}

/**
 * SiteSearch
 *
 * One search across every publicly searchable kind of record. Each type is a
 * bounded page of its own query, serialized by the same resource its listing
 * endpoint uses, so a result renders with the listing's components.
 */
export class SiteSearch {
  private static readonly groups: Record<SearchType, SearchGroup> = {
    tailors: {
      collection: PublicTailorProfileCollection,
      async query({ term, viewerId }) {
        const placement = await placementLevelSql('tailor_profiles')

        return TailorProfile.query()
          .with(PROFILE_RELATIONS)
          .withCount({ 'jobs as completedJobsCount': (q) => q.where({ status: 'completed' }) })
          .scope('withFollowStats', viewerId)
          .scope('publiclyVisible', viewerId)
          .scope('matching', term)
          .addSelect(`${placement} as "placement"`)
          .orderBy([{ placement: 'desc' }, { rating: 'desc' }, { id: 'asc' }] as never)
      },
    },
    sellers: {
      collection: PublicSellerProfileCollection,
      query: ({ term, viewerId }) =>
        SellerProfile.query()
          .with(PROFILE_RELATIONS)
          .scope('withFollowStats', viewerId)
          .scope('publiclyVisible', viewerId)
          .scope('matching', term)
          .orderBy({ rating: 'desc', id: 'asc' }),
    },
    clients: {
      collection: PublicClientProfileCollection,
      query: ({ term, viewerId }) =>
        ClientProfile.query()
          .with(PROFILE_RELATIONS)
          .scope('withFollowStats', viewerId)
          .scope('publiclyVisible', viewerId)
          .scope('matching', term)
          .orderBy({ createdAt: 'asc', id: 'asc' }),
    },
    designs: {
      collection: DesignCollection,
      query: ({ term, gender }) =>
        forAudience(
          Design.query()
            .with('fashionId')
            .scope('discoverable')
            .scope('matching', term)
            .addSelect(`${promotedSql('designs', 'Design')} as "promoted"`)
            .orderBy([{ promoted: 'desc' }, { id: 'asc' }] as never),
          gender,
        ),
    },
    products: {
      collection: MarketProductCollection,
      query: ({ term, gender }) =>
        forAudience(
          MarketListing.query()
            .with(MarketListing.productRelations)
            .scope('discoverable')
            .scope('matching', term)
            .orderBy({ id: 'asc' }),
          gender,
        ),
    },
    posts: {
      collection: SewRequestCollection,
      query: ({ term, gender }) =>
        forAudience(
          SewRequest.query()
            .with(['user', 'fashionId'])
            .withCount('bids')
            .scope('discoverable')
            .scope('matching', term)
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }]),
          gender,
        ),
      async hydrate(rows) {
        await hydrateMedia(rows, 'SewRequest', 'images', 'imageUrls')
        await hydratePostAuthorAvatars(rows as SewRequest[])
      },
    },
  }

  constructor(private readonly options: SearchOptions) {}

  /** Each requested type's page of matches, keyed by type, with its pagination meta. */
  async run(): Promise<Partial<Record<SearchType, unknown>>> {
    const pages = await Promise.all(this.options.types.map((type) => this.page(type)))

    return Object.fromEntries(this.options.types.map((type, index) => [type, pages[index]]))
  }

  private async page(type: SearchType) {
    const group = SiteSearch.groups[type]
    const query = await group.query(this.options)
    const paginator = await query.paginate(this.options.perPage, this.options.page)

    if (group.hydrate) await group.hydrate(paginator.data.all())

    return new group.collection(paginator).getBodyAsync()
  }
}
