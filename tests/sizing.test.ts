import { describe, expect, it } from 'vitest'

import { GarmentCategory } from 'src/app/support/sizing/GarmentCategory'
import { SizeChart } from 'src/app/support/sizing/SizeChart'
import { SizeMatcher } from 'src/app/support/sizing/SizeMatcher'
import { builtinCharts } from 'src/app/support/sizing/builtin-charts'

const dress = GarmentCategory.find('dress')!

const brandChart = SizeChart.fromInput(dress, {
  system: 'BRAND',
  rows: [
    { label: 'L', ranges: { bust: [96, 100], waist: [78, 82], hip: [104, 108] } },
    { label: 'S', ranges: { bust: [84, 88], waist: [66, 70], hip: [92, 96] } },
    { label: 'M', ranges: { bust: [88, 96], waist: [70, 78], hip: [96, 104] } },
  ],
})

describe('size matching', () => {
  it('sorts rows and fits true to size', () => {
    const result = new SizeMatcher({ bust: 90, waist: 72, hip: 98 }).match(brandChart)

    expect(brandChart.rows.map((row) => row.label)).toEqual(['S', 'M', 'L'])
    expect(result).toMatchObject({ size: 'M', confidence: 'high', note: 'True to size' })
  })

  it('sizes up for the largest zone and offers the smaller size', () => {
    const result = new SizeMatcher({ bust: 86, waist: 68, hip: 100 }).match(brandChart)

    expect(result.size).toBe('M')
    expect(result.alternates).toContain('S')
    expect(result.confidence).toBe('medium')
  })

  it('lowers confidence for estimates, gaps and off-chart bodies', () => {
    expect(
      new SizeMatcher({ bust: 90, waist: 72, hip: 98 }, { hip: 'low' }).match(brandChart)
        .confidence,
    ).toBe('low')
    expect(new SizeMatcher({ bust: 90, waist: 72 }).match(brandChart)).toMatchObject({
      size: 'M',
      confidence: 'low',
      basis: { missingZones: ['hip'] },
    })
    expect(new SizeMatcher({ bust: 120, waist: 72, hip: 98 }).match(brandChart)).toMatchObject({
      size: 'L',
      confidence: 'low',
    })
  })

  it('returns no size when no driving zone is measured', () => {
    const result = new SizeMatcher({ neck: 38 }).match(brandChart)

    expect(result.size).toBeNull()
    expect(result.confidence).toBeNull()
  })

  it('converts inch charts to centimetres', () => {
    const chart = SizeChart.fromInput(GarmentCategory.find('top')!, {
      unit: 'in',
      rows: [
        { label: '38', ranges: { bust: [37, 39] } },
        { label: '40', ranges: { bust: [39, 41] } },
      ],
    })

    expect(new SizeMatcher({ bust: 101 }).match(chart).size).toBe('40')
  })

  it('rejects malformed charts', () => {
    expect(() => SizeChart.fromInput(dress, { rows: [] })).toThrow()
    expect(() =>
      SizeChart.fromInput(dress, { rows: [{ label: 'M', ranges: { elbow: [1, 2] } }] }),
    ).toThrow()
    expect(() =>
      SizeChart.fromInput(dress, { rows: [{ label: 'M', ranges: { bust: [90, 80] } }] }),
    ).toThrow()
    expect(() =>
      SizeChart.fromInput(dress, { rows: [{ label: 'M', ranges: { neck: [30, 40] } }] }),
    ).toThrow()
  })

  it('reads shoe sizes off foot length', () => {
    const eu = builtinCharts('womens', ['shoe']).find((chart) => chart.system === 'EU')!

    expect(new SizeMatcher({ 'foot-length': 24 }).match(eu).size).toBe('38')
  })
})
