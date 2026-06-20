import { executeScheduledDeletions, expireOldExports, processDataExports } from '@app/support/account-maintenance'

import { Command } from '@h3ravel/musket'
import { Logger } from '@arkstack/common'
import { expirePendingReferrals } from '@app/support/referrals'
import { sweepGamification } from '@app/support/gamification/sweep'
import { sweepMedia } from '@app/support/media'
import { sweepOrders } from '@app/support/order-sweep'

/**
 * MaintenanceRunCommand
 *
 * Runs every maintenance sweep in one go — the same idempotent jobs the admin
 * dashboard triggers (gamification, orders, accounts, media). Intended for a
 * scheduler/cron: `ark maintenance:run`. Each sweep is isolated so one failure
 * doesn't abort the rest; the command exits non-zero if any sweep failed.
 */
export class MaintenanceRunCommand extends Command {
    protected signature = 'maintenance:run'

    protected description = 'Run all maintenance sweeps (gamification, orders, accounts, media)'

    async handle (): Promise<void> {
        this.info('Running maintenance sweeps…')
        this.newLine()

        let failed = false

        const run = async (label: string, task: () => Promise<unknown>): Promise<void> => {
            try {
                const summary = await task()
                Logger.split(label, JSON.stringify(summary).replaceAll(',', ' | ').replace(/\{/g, '['), 'success')
            } catch (error) {
                failed = true
                this.error(`${label} failed: ${(error as Error).message}`)
            }
        }

        await run('Gamification', () => sweepGamification())
        await run('Orders', () => sweepOrders())
        await run('Accounts', async () => ({
            exportsGenerated: await processDataExports(),
            deletionsExecuted: await executeScheduledDeletions(),
            exportsExpired: await expireOldExports(),
            referralsExpired: await expirePendingReferrals(),
        }))
        await run('Media', () => sweepMedia())

        this.newLine()
        if (failed) {
            this.fail('One or more maintenance sweeps failed.')

            return
        }
        this.success('All maintenance sweeps complete.')
    }
}
