import { CHART_FITS, type ChartFit, builtinCharts } from './builtin-charts'
import { type FitResult, SizeMatcher } from './SizeMatcher'

import type { GarmentCategoryKey } from './GarmentCategory'
import type { Measurement } from '@app/models/Measurement'
import type { SizeChart } from './SizeChart'

/** Standard sizes and chart fits for one measurement profile. */
export class SizeAdvisor {
  private readonly matcher: SizeMatcher

  constructor(profile: Measurement) {
    this.matcher = new SizeMatcher(
      (profile.values ?? {}) as Record<string, number>,
      (profile.estimatedZones ?? {}) as Record<string, 'high' | 'low'>,
    )
  }

  /** Sizes on Itta's generic charts, for each fit unless one is named. */
  standardSizes(options: { fit?: ChartFit; categories?: GarmentCategoryKey[] } = {}) {
    const fits = options.fit ? [options.fit] : CHART_FITS

    return fits.flatMap((fit) =>
      builtinCharts(fit, options.categories).map((chart) => ({
        fit,
        ...this.matcher.match(chart),
      })),
    )
  }

  /** The best row of a specific chart, such as one product's own size chart. */
  fit(chart: SizeChart): FitResult {
    return this.matcher.match(chart)
  }
}
