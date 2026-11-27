export type GarmentCategoryKey = 'top' | 'trousers' | 'dress' | 'skirt' | 'shoe' | 'hat'

/** A kind of garment and the body zones its size is chosen by. */
export class GarmentCategory {
  private static readonly registry: GarmentCategory[] = [
    new GarmentCategory('top', ['bust', 'waist']),
    new GarmentCategory('trousers', ['waist', 'hip']),
    new GarmentCategory('dress', ['bust', 'waist', 'hip']),
    new GarmentCategory('skirt', ['waist', 'hip']),
    new GarmentCategory('shoe', ['foot-length']),
    new GarmentCategory('hat', ['head-circumference']),
  ]

  private constructor(
    readonly key: GarmentCategoryKey,
    readonly zones: string[],
  ) {}

  static all(): GarmentCategory[] {
    return [...GarmentCategory.registry]
  }

  static keys(): GarmentCategoryKey[] {
    return GarmentCategory.registry.map((category) => category.key)
  }

  static find(key: string): GarmentCategory | null {
    return GarmentCategory.registry.find((category) => category.key === key) ?? null
  }
}
