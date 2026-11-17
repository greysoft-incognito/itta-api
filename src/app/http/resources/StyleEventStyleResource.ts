import { Resource } from 'resora'
import { avatarUrlOf } from 'src/app/support/media'

type Attributes = { getAttribute?: (key: string) => unknown }

/**
 * StyleEventStyleResource
 *
 * One Style Day style, mirroring the frontend `StyleEventStyle`. The
 * participant list and the viewer's `participating` flag are only present on
 * the style detail, where they are loaded.
 */
export default class StyleEventStyleResource extends Resource {
  async data() {
    const participants = this.resource.getAttribute?.('participants') as
      { all?: () => Attributes[] } | Attributes[] | undefined
    const rows = Array.isArray(participants) ? participants : participants?.all?.()
    const participating = this.resource.getAttribute?.('participating')

    return {
      id: this.id,
      designId: this.designId ?? undefined,
      fashionId: this.fashionId ?? undefined,
      title: this.title,
      imageUrl: this.imageUrl,
      originalPrice: Number(this.originalPrice),
      eventPrice: Number(this.eventPrice),
      participantCount: Number(this.resource.getAttribute?.('participantCount') ?? 0),
      ...(rows ? { participants: await Promise.all(rows.map((row) => this.tailor(row))) } : {}),
      ...(participating === undefined ? {} : { participating: Boolean(participating) }),
    }
  }

  /** The public summary of a participating tailor. */
  private async tailor(participant: Attributes) {
    const profile = participant.getAttribute?.('tailorProfile') as Attributes | undefined
    const user = profile?.getAttribute?.('user') as Attributes | undefined

    return {
      id: profile?.getAttribute?.('id'),
      name: (user?.getAttribute?.('name') as string | undefined) ?? '',
      username: profile?.getAttribute?.('username') ?? undefined,
      avatarUrl: (await avatarUrlOf(profile)) ?? undefined,
      location: profile?.getAttribute?.('location') ?? undefined,
      rating: Number(profile?.getAttribute?.('rating') ?? 0),
      reviewCount: Number(profile?.getAttribute?.('reviewCount') ?? 0),
    }
  }
}
