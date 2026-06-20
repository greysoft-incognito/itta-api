import { executeScheduledDeletions, expireOldExports, processDataExports } from '@app/support/account-maintenance'

import { Command } from '@h3ravel/musket'
import { Logger } from '@arkstack/common'
import { expirePendingReferrals } from '@app/support/referrals'
import { sweepGamification } from '@app/support/gamification/sweep'
import { sweepMedia } from '@app/support/media'
import { sweepOrders } from '@app/support/order-sweep'
import { sweepSubscriptions } from 'src/app/support/subscription-sweep'

/**
 * MaintenanceRunCommand
 *
 * Runs the maintenance sweeps — the same idempotent jobs the admin dashboard
 * triggers (gamification, orders, accounts, media). Intended for a scheduler/cron:
 * `ark maintenance:run` (all) or `ark maintenance:run --only=orders,media`.
 * Each sweep is isolated so one failure doesn't abort the rest; the command exits
 * non-zero if any selected sweep failed.
 */
export class MaintenanceRunCommand extends Command {
    protected signature = `maintenance:run
        {--only=all : Comma-separated sweeps to run (gamification,orders,accounts,media,subscriptions) }
    `

    protected description = 'Run all maintenance sweeps (gamification, orders, accounts, media)'


    /** 
     * The maintenance sweeps, in run order. Keyed by the `--only` filter value. 
     */
    static SWEEPS: Record<string, { label: string, run: () => Promise<unknown> }> = {
        subscriptions: { label: 'Subscriptions', run: () => sweepSubscriptions() },
        gamification: { label: 'Gamification', run: () => sweepGamification() },
        orders: { label: 'Orders', run: () => sweepOrders() },
        accounts: {
            label: 'Accounts',
            run: async () => ({
                exportsGenerated: await processDataExports(),
                deletionsExecuted: await executeScheduledDeletions(),
                exportsExpired: await expireOldExports(),
                referralsExpired: await expirePendingReferrals(),
            }),
        },
        media: { label: 'Media', run: () => sweepMedia() },
    }

    async handle (): Promise<void> {
        const SWEEPS = MaintenanceRunCommand.SWEEPS

        const raw = String(this.option('only') ?? 'all').trim().toLowerCase()
        const requested = raw === 'all'
            ? []
            : raw.split(',').map(name => name.trim()).filter(Boolean)

        const unknown = requested.filter(name => !(name in SWEEPS))
        if (unknown.length) this.warn(`Ignoring unknown sweep(s): ${unknown.join(', ')}`)

        const selected = (requested.length ? requested : Object.keys(SWEEPS)).filter(name => name in SWEEPS)
        if (!selected.length) {
            this.fail('No valid sweeps selected. Choose from: ' + Object.keys(SWEEPS).join(', '))

            return
        }

        this.info(`Running maintenance sweeps: ${selected.join(', ')}…`)
        this.newLine()

        let failed = false
        for (const name of selected) {
            const { label, run } = SWEEPS[name]
            try {
                Logger.split(label, this.pretty(await run()), 'success')
            } catch (error) {
                failed = true
                this.error(`${label} failed: ${(error as Error).message}`)
            }
        }

        this.newLine()
        if (failed) {
            this.fail('One or more maintenance sweeps failed.')

            return
        }
        this.success('All maintenance sweeps complete.')
    }


    /** 
     * Render a sweep summary object for the console (compact, pipe-separated). 
     * 
     * @param summary 
     * @returns 
     */
    pretty (summary: unknown): string {
        return JSON.stringify(summary)
            .replace(/,/g, ' | ')
            .replace(/\{/g, '[').replace(/\}/g, ']')
            .replace(/":/g, ': ').replace(/"/g, '')
    }
}
