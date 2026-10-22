import {
  COMMISSION_ROLES,
  PayoutPolicy,
  allBuyerFees,
  allDefaultCommissions,
  payoutPolicy,
  platformFeeBps,
  setBuyerFeeBps,
  setDefaultCommissionBps,
  setPayoutPolicy,
  setPlatformFeeBps,
} from '@app/support/settings'
import { COMMISSION_KINDS, CommissionKind } from '@app/models/Plan'
import { RequestException, perPage } from '@arkstack/common'

import { BaseController } from '@controllers/BaseController'
import { GenericResource } from 'resora'
import { SellerPayout } from '@app/models/SellerPayout'
import SellerPayoutCollection from 'src/app/http/resources/SellerPayoutCollection'

/**
 * AdminPayoutController
 *
 * Operator visibility into seller payouts (reconciliation) and the tunable
 * marketplace platform fee. Host-gated + `refunds.manage` permission, like the
 * rest of the finance surface.
 */
export default class AdminPayoutController extends BaseController {
  /** GET /admin/payouts — all seller payouts, newest first, filterable by status. */
  async index() {
    const paginator = await SellerPayout.query()
      .when(this.query.status, (q) => q.where({ status: String(this.query.status) }))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new SellerPayoutCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /admin/settings/platform-fee — the current marketplace fee (bps). */
  async platformFee() {
    return new GenericResource({ bps: await platformFeeBps() }).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** PUT /admin/settings/platform-fee — set the marketplace fee (bps, 0–10000). */
  async setPlatformFee() {
    const data = await this.validate({ bps: ['required', 'integer', 'min:0', 'max:10000'] })
    const bps = await setPlatformFeeBps(Number(data.bps))

    return { status: 'success', message: 'Platform fee updated', code: 200, data: { bps } }
  }

  /**
   * GET /admin/settings/commissions — global commission settings: the default
   * provider rate per transaction kind (used where a plan leaves a kind unset)
   * and the fee each buyer account type pays on top (default 0). Per-plan rates
   * live on the plans themselves.
   */
  async commissions() {
    return new GenericResource(await this.commissionSettings()).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * PUT /admin/settings/commissions — update defaults and/or buyer fees.
   * Body: `{ defaults?: { sew_job: 1500, ... }, buyerFees?: { client: 0, ... } }` (bps).
   */
  async setCommissions() {
    const body = this.body as { defaults?: unknown; buyerFees?: unknown }

    if (!this.isObject(body.defaults) && !this.isObject(body.buyerFees)) {
      throw new RequestException('Send `defaults` and/or `buyerFees` as objects of bps', 422)
    }

    const defaults = this.isObject(body.defaults) ? body.defaults : {}
    const buyerFees = this.isObject(body.buyerFees) ? body.buyerFees : {}

    // Validate everything first so a bad cell doesn't leave a half-applied update.
    for (const kind of Object.keys(defaults)) {
      if (!COMMISSION_KINDS.includes(kind as CommissionKind)) {
        throw new RequestException(`Unknown commission kind "${kind}"`, 422)
      }
      this.assertBps(kind, defaults[kind])
    }
    for (const role of Object.keys(buyerFees)) {
      if (!COMMISSION_ROLES.includes(role as never)) {
        throw new RequestException(`Unknown account type "${role}"`, 422)
      }
      this.assertBps(role, buyerFees[role])
    }

    for (const [kind, bps] of Object.entries(defaults)) {
      await setDefaultCommissionBps(kind as CommissionKind, Number(bps))
    }
    for (const [role, bps] of Object.entries(buyerFees)) {
      await setBuyerFeeBps(role, Number(bps))
    }

    return new GenericResource(await this.commissionSettings()).additional({
      status: 'success',
      message: 'Commissions updated',
      code: 200,
    })
  }

  private async commissionSettings() {
    return { defaults: await allDefaultCommissions(), buyerFees: await allBuyerFees() }
  }

  private isObject(value: unknown): value is Record<string, unknown> {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
  }

  private assertBps(label: string, value: unknown): void {
    const bps = Number(value)

    if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) {
      throw new RequestException(`"${label}" must be an integer 0–10000 bps`, 422)
    }
  }

  /** GET /admin/settings/payout-policy — the withdrawal fee/clearing/min policy. */
  async payoutPolicy() {
    return new GenericResource({ policy: await payoutPolicy() }).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** PUT /admin/settings/payout-policy — update any of feeBps/feeThreshold/clearingDays/minAmount. */
  async setPayoutPolicy() {
    const data = await this.validate({
      feeBps: ['nullable', 'integer', 'min:0', 'max:10000'],
      feeThreshold: ['nullable', 'integer', 'min:0'],
      clearingDays: ['nullable', 'integer', 'min:0', 'max:30'],
      minAmount: ['nullable', 'integer', 'min:0'],
    })

    const patch: Partial<PayoutPolicy> = {}

    if (data.feeBps != null) patch.feeBps = Number(data.feeBps)

    if (data.feeThreshold != null) patch.feeThreshold = Number(data.feeThreshold)

    if (data.clearingDays != null) patch.clearingDays = Number(data.clearingDays)

    if (data.minAmount != null) patch.minAmount = Number(data.minAmount)

    return new GenericResource({ policy: await setPayoutPolicy(patch) }).additional({
      status: 'success',
      message: 'Payout policy updated',
      code: 200,
    })
  }
}
