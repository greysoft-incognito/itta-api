import { Model } from 'arkormx'

export type AccountRequestType = 'data-export' | 'account-deletion'
export type AccountRequestStatus = 'pending' | 'processing' | 'ready' | 'completed' | 'cancelled' | 'failed'

/**
 * AccountRequest
 *
 * A tracked account lifecycle request — a data export or an account deletion.
 * Deletions carry a `scheduledFor` grace date and stay revocable (status
 * `cancelled`) until then.
 */
export class AccountRequest extends Model {
    protected static table = 'account_requests'

    declare id: string
    declare userId: string
    declare type: AccountRequestType
    declare status: AccountRequestStatus
    declare scheduledFor?: string | null
    declare completedAt?: string | null
    declare downloadUrl?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
        scheduledFor: 'scheduled_for',
        completedAt: 'completed_at',
        downloadUrl: 'download_url',
    }
}
