import { Resource } from 'resora'

export default class PartnerAccessLogResource extends Resource {
  data() {
    return {
      id: this.id,
      grantId: this.grantId,
      userId: this.userId,
      action: this.action,
      createdAt: this.createdAt,
    }
  }
}
