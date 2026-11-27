import type { GarmentCategory } from './GarmentCategory'
import { RequestException } from '@arkstack/common'
import { isMeasurementZone } from 'src/app/support/measurement-zones'

export type ZoneRange = [min: number, max: number]

export interface SizeChartRow {
  label: string
  ranges: Record<string, ZoneRange>
}

const CM_PER_INCH = 2.54
const MAX_ROWS = 60

/**
 * A size chart for one garment category: rows of a size label and the body
 * range (cm) each zone must fall in. Rows are kept smallest first.
 */
export class SizeChart {
  readonly rows: SizeChartRow[]

  constructor(
    readonly category: GarmentCategory,
    readonly system: string,
    rows: SizeChartRow[],
  ) {
    const lead = category.zones.find((zone) => rows.some((row) => row.ranges[zone])) ?? ''
    const midpoint = (row: SizeChartRow) =>
      row.ranges[lead] ? (row.ranges[lead][0] + row.ranges[lead][1]) / 2 : Infinity

    this.rows = [...rows].sort((a, b) => midpoint(a) - midpoint(b))
  }

  /** Zones of the category this chart gives ranges for. */
  zones(): string[] {
    return this.category.zones.filter((zone) => this.rows.some((row) => row.ranges[zone]))
  }

  /** Build a chart from a partner's payload, converting inches to cm. */
  static fromInput(
    category: GarmentCategory,
    input: { system?: unknown; unit?: unknown; rows?: unknown },
  ): SizeChart {
    const factor = input.unit === 'in' ? CM_PER_INCH : 1
    const rows = Array.isArray(input.rows) ? input.rows : []

    if (!rows.length || rows.length > MAX_ROWS) {
      throw new RequestException(`A size chart needs between 1 and ${MAX_ROWS} rows`, 422)
    }

    const parsed = rows.map((row, index): SizeChartRow => {
      const { label, ranges } = (row ?? {}) as { label?: unknown; ranges?: unknown }

      if (typeof label !== 'string' || !label.trim()) {
        throw new RequestException(`Row ${index + 1} needs a label`, 422)
      }

      const entries = Object.entries((ranges ?? {}) as Record<string, unknown>).map(
        ([zone, range]): [string, ZoneRange] => {
          const [min, max] = Array.isArray(range) ? range.map(Number) : []

          if (!isMeasurementZone(zone)) {
            throw new RequestException(`Unknown measurement zone: ${zone}`, 422)
          }

          if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
            throw new RequestException(`Row ${label}: ${zone} must be [min, max]`, 422)
          }

          return [zone, [min * factor, max * factor]]
        },
      )

      return { label: label.trim(), ranges: Object.fromEntries(entries) }
    })

    const chart = new SizeChart(category, String(input.system ?? 'partner'), parsed)

    if (!chart.zones().length) {
      throw new RequestException(
        `A ${category.key} chart needs ranges for at least one of: ${category.zones.join(', ')}`,
        422,
      )
    }

    return chart
  }
}
