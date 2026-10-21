import { Migration, SchemaBuilder } from '@arkstack/database'

import { TailorPayout } from '@app/models/TailorPayout'
import { TailorProfile } from '@app/models/TailorProfile'

/**
 * Scope tailor payouts to a specific tailor profile, not just the owning user.
 *
 * A curator (Phase 15B) owns many tailor profiles under one user; each studio
 * earns and withdraws independently, so the withdrawal ledger — the reservation
 * that backs "available balance" — must be keyed per profile, otherwise a payout
 * from one studio would shrink another's available balance. Nullable + FK to
 * `tailor_profiles`.
 */
export default class AddTailorProfileToTailorPayoutsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('tailor_payouts', (table) => {
            table.uuid('tailorProfileId').nullable().map('tailor_profile_id')
                .foreign().references('tailor_profiles', 'id').onDelete('setNull').as('tailor_profile')
            table.index(['tailorProfileId', 'status'])
        })
    }

    /**
     * Runs once after the column exists (never during plan collection). Before
     * Phase 15B every user owned at most one tailor profile, so each historical
     * payout maps unambiguously to that profile.
     */
    public async done (direction: 'up' | 'down'): Promise<void> {
        if (direction !== 'up') return

        const payouts = (await TailorPayout.query().whereNull('tailorProfileId').get()).all()

        for (const payout of payouts) {
            const profile = await TailorProfile.query()
                .where({ userId: payout.getAttribute('tailorId') as string })
                .first()

            if (profile) await payout.fill({ tailorProfileId: profile.id }).save()
        }
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('tailor_payouts', (table) => {
            table.dropColumn('tailorProfileId')
        })
    }
}
