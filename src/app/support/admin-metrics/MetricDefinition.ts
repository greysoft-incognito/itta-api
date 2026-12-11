export type MetricGroup = 'growth' | 'revenue' | 'orders' | 'catalog' | 'trust' | 'engagement'

export type MetricFormat = 'count' | 'naira' | 'rating'

export interface MetricDefinitionInput {
  key: string
  label: string
  group: MetricGroup
  format?: MetricFormat
  table: string
  /** timestamptz column the metric is dated by. */
  dateColumn: string
  /** `count` counts rows, `sum`/`avg` aggregate `valueColumn`. */
  aggregate?: 'count' | 'sum' | 'avg'
  valueColumn?: string
  /** Extra SQL predicate (constant, never user input). */
  where?: string
}

/** One historical metric: what it counts, from which table, dated by which column. */
export class MetricDefinition {
  readonly key: string
  readonly label: string
  readonly group: MetricGroup
  readonly format: MetricFormat
  readonly table: string
  readonly dateColumn: string
  readonly aggregate: 'count' | 'sum' | 'avg'
  readonly valueColumn: string | undefined
  readonly where: string | undefined

  constructor(input: MetricDefinitionInput) {
    this.key = input.key
    this.label = input.label
    this.group = input.group
    this.format = input.format ?? 'count'
    this.table = input.table
    this.dateColumn = input.dateColumn
    this.aggregate = input.aggregate ?? 'count'
    this.valueColumn = input.valueColumn
    this.where = input.where
  }

  /** The aggregate SQL expression over the filtered rows. */
  get valueSql(): string {
    if (this.aggregate === 'count') return 'count(*)'

    return `${this.aggregate}(${this.valueColumn})`
  }

  /** The row predicate besides the date window. */
  get filterSql(): string {
    return this.where ? `and (${this.where})` : ''
  }
}
