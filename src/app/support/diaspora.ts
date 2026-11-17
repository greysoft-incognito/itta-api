export const DESIGN_SEASONS = ['winter', 'summer', 'all-season'] as const

export type DesignSeason = (typeof DESIGN_SEASONS)[number]

export interface DiasporaTagValues {
  diaspora: boolean
  season: DesignSeason | null
}

/**
 * Diaspora-market tags shared by designs and curator submissions: whether the
 * piece is listed for clients abroad, and the climate it is made for.
 */
export class DiasporaTags {
  static readonly rules = {
    diaspora: ['nullable', 'boolean'],
    season: ['nullable', `in:${DESIGN_SEASONS.join(',')}`],
  }

  /**
   * Resolve the tags a payload asks for, or null when it sends neither field.
   * Unsent fields keep their current value; a listed piece without a season
   * is all-season, and an unlisted one carries no season.
   */
  static resolve(
    body: Record<string, unknown>,
    current: Partial<DiasporaTagValues> = {},
  ): DiasporaTagValues | null {
    if (!('diaspora' in body) && !('season' in body)) return null

    const diaspora =
      'diaspora' in body ? DiasporaTags.flag(body.diaspora) : Boolean(current.diaspora)
    const season =
      'season' in body ? (body.season as DesignSeason | null) : (current.season ?? null)

    if (!diaspora) return { diaspora, season: null }

    return { diaspora, season: season ?? 'all-season' }
  }

  /** The seasons a market tab shows (its own plus all-season), or null for no season filter. */
  static seasonsFor(season: unknown): DesignSeason[] | null {
    if (season === 'winter' || season === 'summer') return [season, 'all-season']

    return null
  }

  static flag(value: unknown): boolean {
    return value === true || value === 'true' || value === 1 || value === '1'
  }
}
