import { DB, Migration } from '@arkstack/database'

/**
 * Names orders titled "Custom sew order" after the Style Day style or design
 * their direct request asked for.
 */
export default class NameOrdersAfterRequestedDesignMigration extends Migration {
    public async up (): Promise<void> {}

    public async done (direction: 'up' | 'down'): Promise<void> {
        if (direction !== 'up') return

        await DB.raw(`
            update jobs
            set title = named.title
            from (
                select r.order_id, coalesce(nullif(r.style_event->>'styleTitle', ''), d.title) as title
                from direct_sew_requests r
                left join fashion_ids f
                    on f.value = upper(trim(r.design_reference->>'fashionId'))
                    and lower(f.resource_type) = 'design'
                left join designs d
                    on d.id::text = coalesce(r.design_reference->>'designId', f.resource_id::text)
                where r.order_id is not null
            ) named
            where named.order_id = jobs.id
                and jobs.title = 'Custom sew order'
                and named.title is not null
        `)
    }

    public async down (): Promise<void> {}
}
