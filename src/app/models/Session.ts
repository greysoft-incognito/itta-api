import { Model } from 'arkormx'

export class Session extends Model {
    protected static override table = 'sessions'

    declare userId: string
    declare token: string
    declare role: string
}
