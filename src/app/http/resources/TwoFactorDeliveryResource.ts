import { Resource } from 'resora'

export default class TwoFactorDeliveryResource extends Resource {
  data () {
    return {
      destination: this.destination,
    }
  }
}
