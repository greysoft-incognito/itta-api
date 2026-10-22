import { Command } from '@h3ravel/musket'
import { syncPlanCatalog } from 'src/app/support/features'

/**
 * PlansSyncCommand
 *
 * Writes the default plans (support/features PLAN_BLUEPRINTS) to the database.
 * `ark plans:sync` only adds missing plans and feature rows, keeping admin edits.
 * `ark plans:sync --reset` overwrites the default plans' prices, commission and
 * feature lists with the blueprint — use once when adopting a new pricing
 * structure; admins can adjust everything afterwards.
 */
export class PlansSyncCommand extends Command {
  protected signature = `plans:sync
        {--reset : Overwrite the default plans with the blueprint values}
    `

  protected description = 'Write the default subscription plans to the database'

  async handle(): Promise<void> {
    const reset = Boolean(this.option('reset'))

    await syncPlanCatalog({ reset })

    this.success(reset ? 'Default plans reset to the blueprint.' : 'Missing plans added.')
  }
}
