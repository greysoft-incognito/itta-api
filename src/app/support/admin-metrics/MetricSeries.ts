import { DB } from '@arkstack/database'

import type { MetricDefinition, MetricFormat, MetricGroup } from './MetricDefinition'
import type { MetricRange } from './MetricRange'

export interface MetricSeriesResult {
  key: string
  label: string
  group: MetricGroup
  format: MetricFormat
  points: number[]
  /** The metric over the whole window. */
  total: number
  /** The metric over the equally long window before it. */
  previous: number
}

interface SeriesRow {
  bucket: string
  value: number | string
  total: number | string | null
  previous: number | string | null
}

/**
 * Runs one metric over a range in a single SQL statement: a gap-free bucket
 * series, the window aggregate and the previous window aggregate. Rows are
 * filtered by their date column and grouped in the database.
 */
export class MetricSeries {
  constructor(
    private readonly metric: MetricDefinition,
    private readonly range: MetricRange,
  ) {}

  /** Bucket labels (local dates, YYYY-MM-DD) for a range. */
  static async buckets(range: MetricRange): Promise<string[]> {
    const rows = (
      await DB.raw(
        `select to_char(bucket, 'YYYY-MM-DD') as bucket
        from generate_series(${range.startLocal}, ${range.endLocal} - interval '${range.step}', interval '${range.step}') as bucket
        order by bucket`,
      )
    ).all() as unknown as Array<{ bucket: string }>

    return rows.map((row) => row.bucket)
  }

  async run(): Promise<MetricSeriesResult> {
    const { metric, range } = this
    const column = metric.dateColumn
    const start = range.absolute(range.startLocal)
    const end = range.absolute(range.endLocal)
    const previousStart = range.absolute(range.previousStartLocal)

    const rows = (
      await DB.raw(
        `with buckets as (
          select generate_series(${range.startLocal}, ${range.endLocal} - interval '${range.step}', interval '${range.step}') as bucket
        ),
        grouped as (
          select ${range.bucketOf(column)} as bucket, ${metric.valueSql} as value
          from ${metric.table}
          where ${column} >= ${start} and ${column} < ${end} ${metric.filterSql}
          group by 1
        ),
        current_window as (
          select ${metric.valueSql} as value from ${metric.table}
          where ${column} >= ${start} and ${column} < ${end} ${metric.filterSql}
        ),
        previous_window as (
          select ${metric.valueSql} as value from ${metric.table}
          where ${column} >= ${previousStart} and ${column} < ${start} ${metric.filterSql}
        )
        select to_char(b.bucket, 'YYYY-MM-DD') as bucket,
          coalesce(g.value, 0)::float as value,
          (select value from current_window)::float as total,
          (select value from previous_window)::float as previous
        from buckets b
        left join grouped g on g.bucket = b.bucket
        order by b.bucket`,
      )
    ).all() as unknown as SeriesRow[]

    return {
      key: metric.key,
      label: metric.label,
      group: metric.group,
      format: metric.format,
      points: rows.map((row) => MetricSeries.round(row.value, metric.format)),
      total: MetricSeries.round(rows[0]?.total, metric.format),
      previous: MetricSeries.round(rows[0]?.previous, metric.format),
    }
  }

  private static round(value: unknown, format: MetricFormat): number {
    const number = Number(value ?? 0)

    return format === 'rating' ? Math.round(number * 100) / 100 : Math.round(number)
  }
}
