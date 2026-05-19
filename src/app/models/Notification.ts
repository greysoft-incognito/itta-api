import { Model } from 'arkormx'

export class Notification extends Model {
    protected static override table = 'notifications'

    declare type: string
    declare title: string
    declare message: string
    declare read?: boolean
    declare meta?: Record<string, string>
}
