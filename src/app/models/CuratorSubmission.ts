import { CastMap, Model } from 'arkormx'

import { DesignSeason } from 'src/app/support/diaspora'
import { FashionDesigner } from './FashionDesigner'
import { User } from './User'

export type CuratorSubmissionStatus = 'pending' | 'approved' | 'rejected'

/**
 * CuratorSubmission
 *
 * A design a curator queues for moderation: title, ordered image URLs, category,
 * designer attribution, audience tag. Created `pending`; an admin moderates it
 * (approval → public Design is a separate surface). Owned by `curatorUserId`.
 * Pending and rejected submissions stay in the curator's hands; editing a
 * rejected one resubmits it.
 */
export class CuratorSubmission extends Model {
  protected static table = 'curator_submissions'

  declare id: string
  declare curatorUserId: string
  declare title: string
  declare images: string[] | null
  declare category: string
  declare subCategory: string | null
  declare designerId: string | null
  declare designerName: string
  declare targetGender: string | null
  declare diaspora: boolean
  declare season: DesignSeason | null
  declare notes: string | null
  declare status: CuratorSubmissionStatus
  declare reviewedAt: string | null
  declare rejectionReason: string | null
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    curatorUserId: 'curator_user_id',
    subCategory: 'sub_category',
    designerId: 'designer_id',
    designerName: 'designer_name',
    targetGender: 'target_gender',
    reviewedAt: 'reviewed_at',
    rejectionReason: 'rejection_reason',
  }

  protected override casts: CastMap = {
    images: 'json',
  }

  /** Whether the curator may still edit or withdraw this submission. */
  isRevisable(): boolean {
    return this.getAttribute('status') !== 'approved'
  }

  /** Return a rejected submission to the moderation queue with a clean review. */
  resubmit(): this {
    if (this.getAttribute('status') !== 'rejected') return this

    return this.fill({ status: 'pending', reviewedAt: null, rejectionReason: null })
  }

  curator() {
    return this.belongsTo(User, 'curatorUserId', 'id')
  }

  designer() {
    return this.belongsTo(FashionDesigner, 'designerId', 'id')
  }
}
