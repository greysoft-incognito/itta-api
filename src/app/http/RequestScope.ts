import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Per-request storage for state that would otherwise live on objects shared
 * between requests, such as the controller instances the router creates once
 * per route.
 */
export class RequestScope {
  private static storage = new AsyncLocalStorage<WeakMap<object, Record<string, unknown>>>()

  /** Run `callback` (and everything it awaits) inside a fresh request scope. */
  static run<T>(callback: () => T): T {
    return this.storage.run(new WeakMap(), callback)
  }

  /** The current request's state for `owner`, or undefined outside a request. */
  static stateOf(owner: object): Record<string, unknown> | undefined {
    const store = this.storage.getStore()

    if (!store) return undefined

    let state = store.get(owner)

    if (!state) {
      state = {}
      store.set(owner, state)
    }

    return state
  }
}
