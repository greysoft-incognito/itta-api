import { CastMap, Model, QueryBuilder } from 'arkormx'
import { MarketListingFactory } from 'src/database/factories/MarketListingFactory'
import { MoneyCast } from './Casts/MoneyCast'
import { Reviewable } from '@app/traits/Reviewable'
import { User } from './User'
import { callTraitMethods, use } from '@arkstack/common/utils'

export type MarketKind = 'ready-made' | 'fabric' | 'accessory'

/**
 * MarketListing
 *
 * Thin polymorphic index that unifies marketplace products. Each listing points
 * at a per-kind detail record (Fabric, ReadyMadeProduct, Accessory) which owns
 * the product fields and Fashion ID. Listables are loaded explicitly per kind
 * (see MarketplaceController) rather than via nested morphTo eager loading.
 */
export class MarketListing extends use(Reviewable, Model) {
  protected static table = 'market_listings'
  protected static factoryClass = MarketListingFactory

  /** Relations a listing needs to render as a MarketProduct. */
  static readonly productRelations = [
    'user',
    'user.sellerProfile',
    'listable',
    'listable.fashionId',
  ]

  declare id: string
  declare userId: string
  declare kind: MarketKind
  declare listableType: string
  declare listableId: string
  declare name: string
  declare category?: string
  declare price: number
  declare sellerLocation?: string
  declare soldCount?: number
  declare targetGender?: string | null
  declare showSocialProof: boolean
  declare takenDownAt: Date | null

  protected static columns = {
    userId: 'user_id',
    listableType: 'listable_type',
    listableId: 'listable_id',
    sellerLocation: 'seller_location',
    targetGender: 'target_gender',
    showSocialProof: 'show_social_proof',
    takenDownAt: 'taken_down_at',
  }

  protected override casts: CastMap = {
    price: MoneyCast,
  }

  protected static boot() {
    callTraitMethods(MarketListing, 'boot')
  }

  /** Listings the marketplace shows: taken-down ones are hidden. */
  scopeDiscoverable(query: QueryBuilder<MarketListing>): void {
    query.whereRaw('taken_down_at IS NULL')
  }

  scopeMatching(query: QueryBuilder<MarketListing>, term: string): void {
    query.whereFullText(['name', 'category'], term)
  }

  /** Listings stocked by the seller profile with the given id. */
  scopeSoldBy(query: QueryBuilder<this>, sellerProfileId: string) {
    return query.whereRaw(
      '"user_id" in (select "user_id" from "seller_profiles" where "id"::text = ?)',
      [sellerProfileId],
    )
  }

  user() {
    return this.belongsTo(User, 'userId', 'id')
  }

  listable() {
    return this.morphTo('listable', 'listableType', 'listableId')
  }
}
