import { Model } from '@arkstack/database'

export const json = (value: unknown) => JSON.stringify(value)

export async function persist<TModel extends Model> (
    existing: TModel | null,
    attributes: Record<string, any>,
    create: () => Promise<TModel>,
): Promise<TModel> {
    if (!existing) return await create()

    await existing.fill(attributes).save()

    return existing
}
