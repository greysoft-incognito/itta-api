import { vi } from 'vitest'

/**
 * Stub the Paystack gateway by injecting a fake `paystack-sdk` client on the
 * process-global the wrapper reads ({@link src/app/support/paystack}). This is the
 * reliable seam because the HTTP app loads controllers in a module graph the test
 * runner can't `vi.mock` into — but the global is shared across graphs.
 *
 * Methods are `vi.fn`s returning the SDK's success envelope (`{ status, data }`),
 * so the real wrapper mapping (kobo, authorization capture) still runs and is
 * asserted on. Call {@link clearPaystack} in `afterEach`.
 */
const OVERRIDE = Symbol.for('itta.test.paystackClient')

export interface PaystackStub {
    transaction: {
        initialize: ReturnType<typeof vi.fn>
        verify: ReturnType<typeof vi.fn>
        chargeAuthorization: ReturnType<typeof vi.fn>
    }
    refund: { create: ReturnType<typeof vi.fn> }
}

export function stubPaystack (): PaystackStub {
    const stub: PaystackStub = {
        transaction: {
            initialize: vi.fn().mockResolvedValue({
                status: true,
                data: { authorization_url: 'https://paystack.test/pay/abc', access_code: 'ac_123', reference: 'ref_xyz' },
            }),
            verify: vi.fn().mockResolvedValue({
                status: true,
                data: { status: 'success', reference: 'ref_xyz', amount: 0, currency: 'NGN' },
            }),
            chargeAuthorization: vi.fn().mockResolvedValue({
                status: true,
                data: { status: 'success', reference: 'ref_renew', amount: 0, currency: 'NGN' },
            }),
        },
        refund: {
            create: vi.fn().mockResolvedValue({ status: true, data: { status: 'pending', id: 778899, amount: 0 } }),
        },
    }
    ;(globalThis as Record<symbol, unknown>)[OVERRIDE] = stub

    return stub
}

export function clearPaystack (): void {
    delete (globalThis as Record<symbol, unknown>)[OVERRIDE]
}
