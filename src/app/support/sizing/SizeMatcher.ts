import type { SizeChart } from './SizeChart'

export type FitConfidence = 'high' | 'medium' | 'low'

export interface FitResult {
  category: string
  system: string
  size: string | null
  alternates: string[]
  confidence: FitConfidence | null
  note: string
  basis: {
    zones: string[]
    missingZones: string[]
    estimatedZones: string[]
  }
}

interface ZonePlacement {
  zone: string
  index: number
  position: 'inside' | 'between' | 'below' | 'above'
}

/** A value this close (cm) to the top of its row also suggests the next size up. */
const EDGE_MARGIN_CM = 1

/**
 * Picks the row of a size chart that fits a measurement profile.
 *
 * Each of the category's zones is placed on the chart; the largest size any
 * zone needs is recommended, since a garment can be taken in but not let out.
 */
export class SizeMatcher {
  constructor(
    private readonly values: Record<string, number>,
    private readonly estimated: Record<string, 'high' | 'low'> = {},
  ) {}

  match(chart: SizeChart): FitResult {
    const zones = chart.zones()
    const missingZones = zones.filter((zone) => !this.has(zone))
    const measured = zones.filter((zone) => this.has(zone))
    const estimatedZones = measured.filter((zone) => this.estimated[zone])
    const base = {
      category: chart.category.key,
      system: chart.system,
      basis: { zones: measured, missingZones, estimatedZones },
    }

    if (!measured.length) {
      return {
        ...base,
        size: null,
        alternates: [],
        confidence: null,
        note: `Not enough measurements: needs ${missingZones.join(', ')}`,
      }
    }

    const placements = measured.map((zone) => this.place(chart, zone))
    const index = Math.max(...placements.map((placement) => placement.index))
    const size = chart.rows[index].label
    const alternates = this.alternates(chart, placements, index)

    return {
      ...base,
      size,
      alternates,
      confidence: this.confidence(placements, index, missingZones, estimatedZones),
      note: this.note(chart, placements, index),
    }
  }

  private has(zone: string): boolean {
    return typeof this.values[zone] === 'number' && Number.isFinite(this.values[zone])
  }

  private place(chart: SizeChart, zone: string): ZonePlacement {
    const value = this.values[zone]
    const rows = chart.rows
      .map((row, index) => ({ range: row.ranges[zone], index }))
      .filter((row) => row.range)
    const inside = rows.find(({ range }) => value >= range[0] && value <= range[1])

    if (inside) return { zone, index: inside.index, position: 'inside' }

    if (value < rows[0].range[0]) return { zone, index: rows[0].index, position: 'below' }

    const next = rows.find(({ range }) => value < range[0])

    if (next) return { zone, index: next.index, position: 'between' }

    return { zone, index: rows[rows.length - 1].index, position: 'above' }
  }

  private alternates(chart: SizeChart, placements: ZonePlacement[], index: number): string[] {
    const labels = new Set<string>()
    const smallest = Math.min(...placements.map((placement) => placement.index))

    if (smallest < index) labels.add(chart.rows[smallest].label)

    const row = chart.rows[index]
    const nearTop = placements.some(
      ({ zone }) => row.ranges[zone] && row.ranges[zone][1] - this.values[zone] < EDGE_MARGIN_CM,
    )

    if (nearTop && chart.rows[index + 1]) labels.add(chart.rows[index + 1].label)

    return [...labels]
  }

  private confidence(
    placements: ZonePlacement[],
    index: number,
    missingZones: string[],
    estimatedZones: string[],
  ): FitConfidence {
    const outside = placements.some(({ position }) => position === 'below' || position === 'above')
    const shaky = estimatedZones.some((zone) => this.estimated[zone] === 'low')

    if (missingZones.length || outside || shaky) return 'low'

    const split = placements.some((placement) => placement.index !== index)
    const between = placements.some(({ position }) => position === 'between')

    return split || between || estimatedZones.length ? 'medium' : 'high'
  }

  private note(chart: SizeChart, placements: ZonePlacement[], index: number): string {
    const size = chart.rows[index].label

    if (placements.some(({ position }) => position === 'above')) {
      return `Larger than this chart's biggest size (${size})`
    }

    if (placements.some(({ position }) => position === 'below')) {
      return `Smaller than this chart's smallest size (${size})`
    }

    const smaller = placements.filter((placement) => placement.index < index)

    if (smaller.length) {
      const zones = smaller.map(({ zone }) => zone).join(' and ')

      return `Between ${chart.rows[smaller[0].index].label} and ${size}: ${size} for the best fit, ${chart.rows[smaller[0].index].label} if you prefer it closer at the ${zones}`
    }

    if (placements.some(({ position }) => position === 'between')) {
      return `Between sizes, sized up to ${size}`
    }

    return `True to size`
  }
}
