import { CHART_FITS, type ChartFit } from 'src/app/support/sizing/builtin-charts'
import { GarmentCategory, type GarmentCategoryKey } from 'src/app/support/sizing/GarmentCategory'

import { BaseController } from '@controllers/BaseController'
import type { Measurement } from '@app/models/Measurement'
import { RequestException } from '@arkstack/common'
import { SizeAdvisor } from 'src/app/support/sizing/SizeAdvisor'
import { SizeChart } from 'src/app/support/sizing/SizeChart'
import { liveRelease } from 'src/app/support/measurement-release'

/**
 * PartnerUserController
 *
 * What a linked partner may read about one user, through the grant named by
 * `X-Itta-Grant`. Every read is stamped on the grant and logged.
 */
export default class PartnerUserController extends BaseController {
  /** GET /partner/v1/user/sizes — `categories` (comma list) and `fit` narrow it. */
  async sizes() {
    const profile = await this.profile()
    const categories = this.categoriesFrom(this.query.categories)
    const fit = this.fitFrom(this.query.fit)

    await this.ctx.req.measurementGrant!.recordUse('sizes')

    return this.ok({
      profileUpdatedAt: profile.updatedAt ?? null,
      sizes: new SizeAdvisor(profile).standardSizes({ fit, categories }),
    })
  }

  /** POST /partner/v1/user/fit — `{ category, unit?, system?, rows: [{ label, ranges }] }`. */
  async fit() {
    const data = await this.validate({
      category: ['required', `in:${GarmentCategory.keys().join(',')}`],
      unit: ['nullable', 'in:cm,in'],
      system: ['nullable', 'string', 'max:40'],
      rows: ['required', 'array'],
    })
    const chart = SizeChart.fromInput(GarmentCategory.find(data.category)!, data)
    const profile = await this.profile()

    await this.ctx.req.measurementGrant!.recordUse('fit')

    return this.ctx.res.status(200).json(
      this.ok({
        profileUpdatedAt: profile.updatedAt ?? null,
        ...new SizeAdvisor(profile).fit(chart),
      }),
    )
  }

  /**
   * GET /partner/v1/user/measurements — raw zone values in cm, grouped by body
   * region, with estimate flags. The profile's own label stays private.
   */
  async measurements() {
    const { profileLabel: _label, ...released } = liveRelease(await this.profile())

    await this.ctx.req.measurementGrant!.recordUse('measurements')

    return this.ok(released)
  }

  protected async profile(): Promise<Measurement> {
    const profile = await this.ctx.req.measurementGrant!.profile()

    if (!profile) throw new RequestException('This user has no measurements yet', 404)

    return profile
  }

  private categoriesFrom(input: unknown): GarmentCategoryKey[] | undefined {
    if (!input) return undefined

    const requested = String(input)
      .split(',')
      .map((key) => key.trim())
      .filter(Boolean)
    const unknown = requested.filter((key) => !GarmentCategory.find(key))

    if (unknown.length) {
      throw new RequestException(
        `Unknown categories: ${unknown.join(', ')}. Use: ${GarmentCategory.keys().join(', ')}`,
        422,
      )
    }

    return requested as GarmentCategoryKey[]
  }

  private fitFrom(input: unknown): ChartFit | undefined {
    if (!input) return undefined

    if (!CHART_FITS.includes(input as ChartFit)) {
      throw new RequestException(`fit must be one of: ${CHART_FITS.join(', ')}`, 422)
    }

    return input as ChartFit
  }

  protected ok(data: unknown) {
    return { status: 'success', message: 'OK', code: 200, data }
  }
}
