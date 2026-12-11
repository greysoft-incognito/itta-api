export type MetricRangeKey = '7d' | '30d' | '90d' | '12m'

type BucketUnit = 'day' | 'week' | 'month'

const RANGES: Record<MetricRangeKey, { unit: BucketUnit; buckets: number }> = {
  '7d': { unit: 'day', buckets: 7 },
  '30d': { unit: 'day', buckets: 30 },
  '90d': { unit: 'week', buckets: 13 },
  '12m': { unit: 'month', buckets: 12 },
}

/** Business timezone the dashboard buckets fall in. */
export const METRICS_TIMEZONE = 'Africa/Lagos'

/**
 * A bounded reporting window: a fixed number of day, week or month buckets
 * ending with the current one, plus the equally long window before it for
 * period-over-period comparison. Only whitelisted keys exist, so the SQL
 * fragments it renders are safe to inline.
 */
export class MetricRange {
  private constructor(
    readonly key: MetricRangeKey,
    readonly unit: BucketUnit,
    readonly buckets: number,
  ) {}

  static parse(value: unknown): MetricRange {
    const key = (typeof value === 'string' && value in RANGES ? value : '30d') as MetricRangeKey
    const { unit, buckets } = RANGES[key]

    return new MetricRange(key, unit, buckets)
  }

  static keys(): MetricRangeKey[] {
    return Object.keys(RANGES) as MetricRangeKey[]
  }

  get step(): string {
    return `1 ${this.unit}`
  }

  /** Local start of the current bucket. */
  private get currentBucket(): string {
    return `date_trunc('${this.unit}', now() at time zone '${METRICS_TIMEZONE}')`
  }

  /** Local timestamp where the window starts. */
  get startLocal(): string {
    return `(${this.currentBucket} - interval '${this.buckets - 1} ${this.unit}')`
  }

  /** Local timestamp where the window ends (exclusive). */
  get endLocal(): string {
    return `(${this.currentBucket} + interval '${this.step}')`
  }

  /** Local timestamp where the comparison window starts. */
  get previousStartLocal(): string {
    return `(${this.startLocal} - interval '${this.buckets} ${this.unit}')`
  }

  /** Converts a local timestamp expression to timestamptz so column indexes stay usable. */
  absolute(local: string): string {
    return `(${local} at time zone '${METRICS_TIMEZONE}')`
  }

  /** Buckets a timestamptz column in local time. */
  bucketOf(column: string): string {
    return `date_trunc('${this.unit}', ${column} at time zone '${METRICS_TIMEZONE}')`
  }
}
