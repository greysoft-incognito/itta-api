import { METRIC_CATALOG } from './catalog'
import { MetricBreakdowns, type MetricBreakdown } from './MetricBreakdowns'
import { MetricRange, type MetricRangeKey } from './MetricRange'
import { MetricSeries, type MetricSeriesResult } from './MetricSeries'

export interface DashboardSeries {
  range: MetricRangeKey
  unit: MetricRange['unit']
  ranges: MetricRangeKey[]
  buckets: string[]
  metrics: MetricSeriesResult[]
}

/** Historical series and current breakdowns behind the admin dashboard. */
export class DashboardStats {
  async series(rangeKey: unknown): Promise<DashboardSeries> {
    const range = MetricRange.parse(rangeKey)

    const [buckets, metrics] = await Promise.all([
      MetricSeries.buckets(range),
      Promise.all(METRIC_CATALOG.map((metric) => new MetricSeries(metric, range).run())),
    ])

    return { range: range.key, unit: range.unit, ranges: MetricRange.keys(), buckets, metrics }
  }

  breakdowns(): Promise<MetricBreakdown[]> {
    return new MetricBreakdowns().all()
  }
}
