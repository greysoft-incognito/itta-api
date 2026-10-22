import { RequestException } from '@arkstack/common'

/**
 * An action needs a plan feature, or more of it, than the user's plan allows. A
 * 403 whose body carries `reason: 'plan_limit'`, the feature key and the cap, so
 * the app can offer an upgrade instead of only showing the message.
 */
export class PlanLimitException extends RequestException {
  /** Merged into the error response by the error handler. */
  readonly body: { reason: 'plan_limit'; feature: string; limit: number }

  constructor(message: string, feature: string, limit: number) {
    super(message, 403)
    this.name = 'PlanLimitException'
    this.body = { reason: 'plan_limit', feature, limit }
  }
}
