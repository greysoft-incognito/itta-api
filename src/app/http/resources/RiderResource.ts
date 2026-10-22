import { Resource } from 'resora'

/**
 * The rider's own profile. Admin-provisioned; `online` gates offer matching and
 * `activeShipmentId` is the single run they may hold in v1.
 */
export default class RiderResource extends Resource {
  data() {
    const user = this.resource.getAttribute?.('user') as {
      getAttribute?: (k: string) => unknown
    } | null

    return {
      id: this.id,
      role: 'rider',
      name: (user?.getAttribute?.('name') as string) ?? null,
      vehicle: this.vehicle,
      plateNumber: this.plateNumber ?? null,
      city: this.city,
      online: Boolean(this.online),
      active: Boolean(this.active),
      activeShipmentId: this.activeShipmentId ?? null,
      completedRuns: Number(this.completedRuns ?? 0),
      failedRuns: Number(this.failedRuns ?? 0),
      rating: Number(this.rating ?? 0),
      // Contact details and earnings: present when loaded for the admin console.
      email: (user?.getAttribute?.('email') as string) ?? null,
      phone: (user?.getAttribute?.('phone') as string) ?? null,
      earnings: this.resource.getAttribute?.('earnings') ?? undefined,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}
