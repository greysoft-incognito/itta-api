import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Tailors who opted in to sew a Style Day style at its event price.
 */
export default class CreateStyleEventParticipantsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('style_event_participants', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('styleEventStyleId').map('style_event_style_id')
                .foreign().references('style_event_styles', 'id').onDelete('cascade').as('style')
                .inverseAlias('participants')
            table.uuid('tailorProfileId').map('tailor_profile_id')
                .foreign().references('tailor_profiles', 'id').onDelete('cascade').as('tailorProfile')
                .inverseAlias('styleEventParticipations')
            table.timestamps('camel', 'snake')

            table.unique(['styleEventStyleId', 'tailorProfileId'], 'oneParticipationPerStyle')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('style_event_participants')
    }
}
