import { Model } from 'arkormx'

import { StyleEventStyle } from './StyleEventStyle'
import { TailorProfile } from './TailorProfile'

/**
 * StyleEventParticipant
 *
 * A tailor who opted in to sew a Style Day style at its event price.
 */
export class StyleEventParticipant extends Model {
  protected static table = 'style_event_participants'

  declare id: string
  declare styleEventStyleId: string
  declare tailorProfileId: string
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    styleEventStyleId: 'style_event_style_id',
    tailorProfileId: 'tailor_profile_id',
  }

  style() {
    return this.belongsTo(StyleEventStyle, 'styleEventStyleId', 'id')
  }

  tailorProfile() {
    return this.belongsTo(TailorProfile, 'tailorProfileId', 'id')
  }
}
