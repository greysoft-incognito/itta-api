import { Resource } from 'resora'

/**
 * SewRequestResource
 */
export default class SewRequestResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof SewRequestResource
     */
    data () {
        return {
            id: this.id,
            userId: this.userId,
            title: this.title,
            notes: this.notes ?? null,
            images: this.images ?? [],
            attachedDesignIds: this.attachedDesignIds ?? [],
            attachedFabricId: this.attachedFabricId ?? null,
            attachedFabricTag: this.attachedFabricTag ?? null,
            attachedFabricImage: this.attachedFabricImage ?? null,
            fabricIntent: this.fabricIntent ?? null,
            fabric: this.fabric ?? null,
            color: this.color ?? null,
            occasion: this.occasion ?? null,
            budgetMin: this.budgetMin ?? null,
            budgetMax: this.budgetMax ?? null,
            status: this.status,
            location: this.location ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
