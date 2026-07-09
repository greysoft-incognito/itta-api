import { Job } from '@arkstack/jobs'
import { Logger } from '@arkstack/common'
import { Notification } from '@arkstack/notifications'

export type NotificationChannel = 'email' | 'sms'

/**
 * Serializable description of one outgoing notification. Only plain values —
 * this payload is JSON-encoded onto the queue, so no model instances.
 */
export interface SendNotificationPayload {
    channel: NotificationChannel
    recipient: string
    template: string
    subject?: string
    /** View used to render an email body; ignored for SMS. */
    view?: string
    data?: Record<string, unknown>
}

/**
 * SendNotification
 *
 * Delivers a single email/SMS off the request path. Dispatched onto the queue so
 * a slow or failing provider (SMTP down, wrong TLS, rate limit) can never delay
 * or break the process that triggered it — the request only enqueues. On the
 * async drivers (database/redis) a failed delivery is retried up to `tries`
 * times with a `backoff`; a permanent failure is logged in `failed()` and lands
 * in the failed-jobs record rather than surfacing to the user.
 *
 * With the `sync` connection (local/tests) it runs inline — same behaviour as a
 * direct send. Set `QUEUE_CONNECTION=database` (or `redis`) + run `ark
 * queue:work` in staging/prod to get the decoupling + retries.
 */
export class SendNotification extends Job {
    tries = 3
    backoff = 30

    constructor (public payload: SendNotificationPayload) {
        super()
    }

    /**
     * Execute the job.
     */
    async handle () {
        const { channel, recipient, template, subject, view, data } = this.payload

        if (channel === 'sms') {
            await Notification.sms()
                .recipient(recipient)
                .send(template, undefined, undefined, data)

            return
        }

        const mail = Notification.email().recipient(recipient)
        // Only set a view when the caller specified one — some emails (password
        // reset) render straight from the template without a wrapper view.
        if (view) mail.view(view)
        await mail.send(template, subject, undefined, data)
    }

    /**
     * Runs once every retry is exhausted. Log and move on — the triggering
     * request has long since completed, so there's nothing to fail back to.
     */
    async failed (error: unknown) {
        const message = error instanceof Error ? error.message : String(error)
        Logger.error(
            `Notification delivery failed after ${this.tries} attempts ` +
            `(${this.payload.channel} → ${this.payload.recipient}): ${message}`,
            error as never,
        )
    }
}
