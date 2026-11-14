import { DB, Migration, SchemaBuilder } from '@arkstack/database'

/**
 * A dispute belongs to either a sew order or a rental (a contested damage
 * claim), so `orderId` becomes optional and `rentalId` joins it.
 */
export default class AddRentalToDisputesMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('disputes', (table) => {
            table.uuid('orderId').nullable().map('order_id').change()
            table.uuid('rentalId').nullable().map('rental_id')
                .foreign().references('rentals', 'id').onDelete('cascade').as('rental')
                .inverseAlias('disputes')

            table.index(['rentalId'])
        })
    }

    /**
     * Gives rentals disputed before disputes had a rental a real thread: one
     * dispute per rental, opened by the renter with their reason, which the
     * rental then points at in place of its placeholder `rdsp-` reference.
     */
    public async done (direction: 'up' | 'down'): Promise<void> {
        if (direction !== 'up') return

        await DB.raw(`
            insert into disputes (rental_id, opened_by, opened_by_id, category, status, "createdAt", "updatedAt")
            select r.id, 'client', r.client_id::uuid, 'damaged-or-defective', 'open',
                coalesce((r.damage_dispute->>'openedAt')::timestamptz, now()), now()
            from rentals r
            where r.dispute_id like 'rdsp-%'
        `)

        await DB.raw(`
            insert into dispute_messages (dispute_id, party, author_id, author_name, body, "createdAt", "updatedAt")
            select d.id, 'client', d.opened_by_id,
                trim(concat_ws(' ', u.first_name, u.last_name)),
                coalesce(r.damage_dispute->>'reason', ''), d."createdAt", d."createdAt"
            from disputes d
            join rentals r on r.id = d.rental_id
            left join users u on u.id = d.opened_by_id
            where r.dispute_id like 'rdsp-%'
        `)

        await DB.raw(`
            update rentals r
            set dispute_id = d.id::text
            from disputes d
            where d.rental_id = r.id and r.dispute_id like 'rdsp-%'
        `)
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('disputes', (table) => {
            table.dropColumn('rental_id')
            table.uuid('orderId').map('order_id').change()
        })
    }
}
