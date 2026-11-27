import { GarmentCategory, type GarmentCategoryKey } from './GarmentCategory'
import { SizeChart, type SizeChartRow, type ZoneRange } from './SizeChart'

export type ChartFit = 'womens' | 'mens'

export const CHART_FITS: ChartFit[] = ['womens', 'mens']

const LETTERS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']

type LetterRanges = Record<'bust' | 'waist' | 'hip', ZoneRange>

/** Women's body ranges (cm) per letter size. */
const WOMENS: LetterRanges[] = [
  { bust: [78, 82], waist: [60, 64], hip: [84, 88] },
  { bust: [82, 86], waist: [64, 68], hip: [88, 92] },
  { bust: [86, 92], waist: [68, 74], hip: [92, 98] },
  { bust: [92, 98], waist: [74, 80], hip: [98, 104] },
  { bust: [98, 104], waist: [80, 86], hip: [104, 110] },
  { bust: [104, 112], waist: [86, 94], hip: [110, 118] },
  { bust: [112, 120], waist: [94, 102], hip: [118, 126] },
]

/** Men's body ranges (cm) per letter size; `bust` is the chest. */
const MENS: LetterRanges[] = [
  { bust: [82, 87], waist: [66, 71], hip: [84, 89] },
  { bust: [87, 92], waist: [71, 76], hip: [89, 94] },
  { bust: [92, 100], waist: [76, 84], hip: [94, 102] },
  { bust: [100, 108], waist: [84, 92], hip: [102, 110] },
  { bust: [108, 116], waist: [92, 100], hip: [110, 118] },
  { bust: [116, 124], waist: [100, 108], hip: [118, 126] },
  { bust: [124, 132], waist: [108, 116], hip: [126, 134] },
]

/** Foot length (cm) with EU, UK, US men's and US women's labels. */
const SHOES: [eu: string, uk: string, usMens: string, usWomens: string, range: ZoneRange][] = [
  ['35', '2.5', '3.5', '5', [22.0, 22.5]],
  ['36', '3.5', '4.5', '6', [22.5, 23.0]],
  ['37', '4', '5', '6.5', [23.0, 23.8]],
  ['38', '5', '6', '7.5', [23.8, 24.5]],
  ['39', '6', '7', '8.5', [24.5, 25.2]],
  ['40', '6.5', '7.5', '9', [25.2, 25.8]],
  ['41', '7.5', '8.5', '10', [25.8, 26.5]],
  ['42', '8', '9', '10.5', [26.5, 27.2]],
  ['43', '9', '10', '11.5', [27.2, 27.8]],
  ['44', '9.5', '10.5', '12', [27.8, 28.5]],
  ['45', '10.5', '11.5', '13', [28.5, 29.2]],
  ['46', '11', '12', '13.5', [29.2, 29.8]],
  ['47', '12', '13', '14.5', [29.8, 30.5]],
]

const HATS: [string, ZoneRange][] = [
  ['S', [53, 55]],
  ['M', [55, 57]],
  ['L', [57, 59]],
  ['XL', [59, 61]],
  ['XXL', [61, 63]],
]

function category(key: GarmentCategoryKey): GarmentCategory {
  return GarmentCategory.find(key)!
}

function letterChart(key: GarmentCategoryKey, table: LetterRanges[]): SizeChart {
  const zones = category(key).zones as (keyof LetterRanges)[]
  const rows: SizeChartRow[] = table.map((ranges, index) => ({
    label: LETTERS[index],
    ranges: Object.fromEntries(zones.map((zone) => [zone, ranges[zone]])),
  }))

  return new SizeChart(category(key), 'INT', rows)
}

function shoeChart(system: string, pick: (row: (typeof SHOES)[number]) => string): SizeChart {
  return new SizeChart(
    category('shoe'),
    system,
    SHOES.map((row) => ({ label: pick(row), ranges: { 'foot-length': row[4] } })),
  )
}

function hatChart(): SizeChart {
  return new SizeChart(
    category('hat'),
    'INT',
    HATS.map(([label, range]) => ({ label, ranges: { 'head-circumference': range } })),
  )
}

const CHARTS: Record<ChartFit, SizeChart[]> = {
  womens: [
    letterChart('top', WOMENS),
    letterChart('dress', WOMENS),
    letterChart('skirt', WOMENS),
    letterChart('trousers', WOMENS),
    shoeChart('EU', (row) => row[0]),
    shoeChart('UK', (row) => row[1]),
    shoeChart('US', (row) => row[3]),
    hatChart(),
  ],
  mens: [
    letterChart('top', MENS),
    letterChart('trousers', MENS),
    shoeChart('EU', (row) => row[0]),
    shoeChart('UK', (row) => row[1]),
    shoeChart('US', (row) => row[2]),
    hatChart(),
  ],
}

/** Itta's generic charts for a fit, optionally narrowed to some categories. */
export function builtinCharts(fit: ChartFit, categories?: GarmentCategoryKey[]): SizeChart[] {
  return CHARTS[fit].filter((chart) => !categories || categories.includes(chart.category.key))
}
