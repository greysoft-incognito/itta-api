import { Resource } from 'resora'

export default class AddressResource extends Resource {
    data () {
        return {
            id: this.id,
            label: this.label ?? null,
            recipientName: this.recipientName ?? null,
            phone: this.phone ?? null,
            line1: this.line1,
            line2: this.line2 ?? null,
            city: this.city,
            state: this.state,
            country: this.country ?? 'NG',
            postalCode: this.postalCode ?? null,
            // Optional rider-routing coordinates (§8.z) — a bonus that upgrades a
            // delivery quote from zone to geo banding, never a requirement.
            lat: this.lat ?? null,
            lng: this.lng ?? null,
            isDefault: Boolean(this.isDefault),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
