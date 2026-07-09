import { JobRegistry } from '@arkstack/jobs'
import { SendNotification } from './SendNotification'

/**
 * Job registry.
 *
 * A queue worker (`ark queue:work`, on the database/redis drivers) reconstructs
 * a job from its serialized payload by class name, so every dispatchable job
 * must be registered before the worker dequeues. The base `Job` constructor
 * registers on instantiation — enough for the `sync` driver and the dispatching
 * process — but a worker resolves a class it may never have instantiated, so we
 * register them explicitly here. Import this barrel from bootstrap (API) and any
 * worker entrypoint so both sides share the same registry.
 */
JobRegistry.register(SendNotification)

export { SendNotification }
