import { Router } from '@arkstack/driver-express'
import { CoreRouter } from 'clear-router/core'

/**
 * Bridge ArkORMX's route-model-binding plugin onto the Express router.
 *
 * clear-router keeps its plugin state per router *namespace* — `CoreRouter`
 * lives under `clear-router:core`, the Express driver's `Router` under
 * `clear-router:express`. `@arkstack/database/setup` registers ArkORMX's
 * binding plugin with `CoreRouter.use(...)`, so the router that actually
 * serves requests never sees its argument resolver: every `@Bind()` parameter
 * falls back to an auto-discovered, *empty* model instance. That surfaces as
 * silent nonsense downstream — 403s from ownership checks (`model.userId` is
 * undefined), 404s from detail lookups, and 500s from aggregates/morph writes
 * on a model with no id.
 *
 * Copying the core namespace's resolvers onto the driver's router restores
 * binding. Drop this once the framework registers plugin resolvers globally.
 */
type ResolverHolder = { pluginArgumentResolvers?: Set<unknown> }

const core = (CoreRouter as unknown as ResolverHolder).pluginArgumentResolvers
const driver = (Router as unknown as ResolverHolder).pluginArgumentResolvers

if (core && driver) {
    for (const resolver of core) {
        driver.add(resolver)
    }
}
