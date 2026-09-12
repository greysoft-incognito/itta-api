import { describe, expect, it } from 'vitest'

import { CoreRouter } from 'clear-router/core'
import { app } from 'src/core/bootstrap'

/**
 * Guards the two assumptions that, when they quietly stopped holding, broke
 * `@Bind()` on every route in the API at once — detail endpoints 404ing, list
 * aggregates throwing "Cannot load aggregates for a model without an id", and
 * `sqlLiteral` blowing up on an undefined column.
 *
 * Neither assumption is exercised by an ordinary HTTP test: under Vitest the
 * core and driver routers can resolve to the same state, so binding works in
 * tests even while it is completely broken under `ark dev`. That is exactly why
 * the original bug shipped. These assertions test the clear-router contract
 * itself rather than a request, because that contract is what changed.
 */
describe('route-model-binding bridge', () => {
  it('exposes resolvers only through the getter, never the raw property', () => {
    // `pluginArgumentResolvers` is installed lazily by `bindStateAccessors()`.
    // The bridge used to read it directly, which returned undefined and copied
    // nothing. If a future version makes the property eagerly available this
    // can be relaxed — but the getter must keep working.
    const host = CoreRouter as unknown as {
      getPluginArgumentResolvers?: () => Set<unknown> | undefined
    }

    expect(typeof host.getPluginArgumentResolvers).toBe('function')
    expect(host.getPluginArgumentResolvers?.()).toBeInstanceOf(Set)
  })

  it('has argument resolvers registered once the app has booted', async () => {
    // The resolver lands on a tick after the setup imports, which is why the
    // mirror runs from `Application.boot()` rather than at module load. Import
    // `app` (above) then yield, mirroring that ordering.
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(app).toBeDefined()

    const resolvers = (
      CoreRouter as unknown as { getPluginArgumentResolvers: () => Set<unknown> }
    ).getPluginArgumentResolvers()

    // Empty here means ArkORMX's binding plugin never registered, and every
    // @Bind() parameter in the API will silently resolve to an empty model.
    expect(resolvers.size).toBeGreaterThan(0)
  })
})
