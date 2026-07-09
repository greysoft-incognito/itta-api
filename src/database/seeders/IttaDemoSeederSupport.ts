import { fakerEN_NG } from '@faker-js/faker'
import { pictwoImage } from '@pictwo/faker'

import { Media } from 'src/app/models/Media'
import { MediaFactory } from '../factories/MediaFactory'
import { Model } from '@arkstack/database'

/**
 * Shared faker for seeders, extended with the fashion-aware Pictwo image
 * provider so `faker.image.{avatar,fashion,africanFashion,fabric}` yields
 * on-brand imagery (matches how the model factories build theirs).
 */
export const faker = { ...fakerEN_NG, image: pictwoImage() }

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

/**
 * Seed an avatar Media owned by `ownerId`. Profile resources read
 * `avatarMedia.url` directly (not via Storage), so a plain external image URL
 * renders as-is — unlike the polymorphic Design/Catalog media, which resolve
 * through `Storage.disk().getUrl()` and can't carry an external URL.
 */
export async function seedAvatarMedia (ownerId: string, url: string): Promise<Media> {
    return Media.factory<MediaFactory>().create({
        ownerId,
        url,
        purpose: 'avatar',
        status: 'ready',
    } as never)
}
