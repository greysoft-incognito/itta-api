import { Router } from '@arkstack/driver-express'
import { CoreRouter } from 'clear-router/core'

/**
 * Bridge ArkORMX's route-model-binding plugin onto the Express router.
 *
 * clear-router keeps its plugin state per router *namespace* — `CoreRouter`
 * lives under `clear-router:core`, the Express driver's `Router` under
 * `clear-router:express`. `@arkstack/database/setup` registers ArkORMX's
 * binding plugin against `CoreRouter`, so the router that actually serves
 * requests never sees its argument resolver: every `@Bind()` parameter falls
 * back to an auto-discovered, *empty* model instance.
 *
 * That failure is invisible at the routing layer and only corrupts the DATA,
 * which is why it survived so long: detail routes 404 (the lookup ran against
 * no id), aggregates throw "Cannot load aggregates for a model without an id",
 * and anything reading a column off the bound model throws a TypeError on
 * undefined. Mirroring the resolvers onto the driver's router restores it.
 *
 * Two things make this fiddly, both learned the hard way:
 *
 * 1. **Read the state through the static getters, never the properties.**
 *    `pluginArgumentResolvers` is installed lazily by `bindStateAccessors()`,
 *    so touching it directly returns `undefined` until something else triggers
 *    that bind.
 * 2. **The resolvers register asynchronously.** At module-evaluation time the
 *    core set is still empty; the plugin lands on a later tick. Mirroring at
 *    import — which is what this file used to do — therefore copied nothing,
 *    every time. Call [[mirrorRouteBinding]] from the boot sequence instead,
 *    after the setup imports have settled and before the routes bind.
 *
 * Drop all of this once the framework registers plugin resolvers globally.
 */
type ResolverHost = {
  getPluginArgumentResolvers?: () => Set<unknown> | undefined
  getPluginHttpCtxResolvers?: () => Set<unknown> | undefined
}

function mirror(read: (host: ResolverHost) => Set<unknown> | undefined): number {
  const source = read(CoreRouter as unknown as ResolverHost)
  const target = read(Router as unknown as ResolverHost)

  // The same Set means both namespaces already share state (as they do under
  // Vitest's module resolution) — there is nothing to copy.
  if (!source || !target) return 0

  if (source === target) return target.size

  for (const resolver of source) target.add(resolver)

  return target.size
}

/**
 * Mirror clear-router's plugin resolvers onto the Express driver's router.
 * Idempotent — the targets are Sets, so re-running adds nothing.
 */
export function mirrorRouteBinding(): void {
  const args = mirror((host) => host.getPluginArgumentResolvers?.())

  mirror((host) => host.getPluginHttpCtxResolvers?.())

  if (args === 0) {
    // Loud on purpose. Silence here means every @Bind() route serves empty
    // models, and the symptoms show up far from the cause.
    console.warn(
      '[route-binding] no argument resolvers reached the Express router — ' +
        '@Bind() parameters will resolve to empty models.',
    )
  }
}
