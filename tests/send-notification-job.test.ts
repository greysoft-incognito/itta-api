import { afterEach, describe, expect, it, vi } from 'vitest'

import { Notification } from '@arkstack/notifications'
import { SendNotification } from 'src/app/jobs/SendNotification'
import { app } from 'src/core/bootstrap'

void app

/** A chainable stub that records the terminal `send(...)` call. */
function stubChannel() {
    const calls: any[] = []
    const builder: any = {
        recipient: () => builder,
        view: () => builder,
        send: (...args: any[]) => {
            calls.push(args)

            return Promise.resolve()
        },
    }

    return { builder, calls }
}

describe('SendNotification job', () => {
    afterEach(() => vi.restoreAllMocks())

    it('delivers an email through the notification channel with a view', async () => {
        const email = stubChannel()
        const emailSpy = vi.spyOn(Notification, 'email').mockReturnValue(email.builder)

        await new SendNotification({
            channel: 'email',
            recipient: 'buyer@example.com',
            template: 'verify',
            subject: 'Verify your email',
            view: 'email/template',
            data: { code: '123456' },
        }).handle()

        expect(emailSpy).toHaveBeenCalledOnce()
        expect(email.calls).toHaveLength(1)
        // send(template, subject, _, data)
        expect(email.calls[0][0]).toBe('verify')
        expect(email.calls[0][1]).toBe('Verify your email')
        expect(email.calls[0][3]).toMatchObject({ code: '123456' })
    })

    it('delivers an SMS without touching the email channel', async () => {
        const sms = stubChannel()
        const smsSpy = vi.spyOn(Notification, 'sms').mockReturnValue(sms.builder)
        const emailSpy = vi.spyOn(Notification, 'email')

        await new SendNotification({
            channel: 'sms',
            recipient: '+2348012345678',
            template: 'verify-sms',
            data: { code: '654321' },
        }).handle()

        expect(smsSpy).toHaveBeenCalledOnce()
        expect(emailSpy).not.toHaveBeenCalled()
        expect(sms.calls[0][0]).toBe('verify-sms')
        expect(sms.calls[0][3]).toMatchObject({ code: '654321' })
    })

    it('runs inline under the sync driver when dispatched', async () => {
        const email = stubChannel()
        vi.spyOn(Notification, 'email').mockReturnValue(email.builder)

        await SendNotification.dispatch({
            channel: 'email',
            recipient: 'sync@example.com',
            template: 'verify',
            data: {},
        })

        expect(email.calls).toHaveLength(1)
    })
})
