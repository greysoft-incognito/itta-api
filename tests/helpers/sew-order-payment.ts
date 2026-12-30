import { PaystackStub, clearPaystack, stubPaystack } from '../setup/paystack'

import { Job } from 'src/app/models/Job'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'

const OVERRIDE = Symbol.for('itta.test.paystackClient')

/**
 * Pay for an accepted sew order as its client through the real pay and verify
 * endpoints, with Paystack stubbed to report a successful charge of the amount
 * due. Reuses a Paystack stub the test already installed.
 */
export async function payOrder(clientToken: string, orderId: string): Promise<void> {
  const existing = (globalThis as Record<symbol, unknown>)[OVERRIDE] as PaystackStub | undefined
  const stub = existing ?? stubPaystack()

  const init = await apiRequest(app).post(`/api/orders/${orderId}/pay`).auth(clientToken).send({})

  if (init.status !== 201) throw new Error(`Paying order ${orderId} failed: ${init.text}`)

  const { reference, amount } = init.body.data

  stub.transaction.verify.mockResolvedValueOnce({
    status: true,
    data: { status: 'success', reference, amount: amount * 100, currency: 'NGN' },
  })

  const verified = await apiRequest(app).get(`/api/payments/${reference}/verify`).auth(clientToken)

  if (!verified.body.data?.paid) throw new Error(`Order ${orderId} was not paid: ${verified.text}`)

  if (!existing) clearPaystack()
}

/** Mark a fixture order as paid, as the payment webhook would. */
export async function markPaid<T extends Job>(order: T): Promise<T> {
  await order.fill({ status: 'active', paidAt: new Date() }).save()

  return order
}
