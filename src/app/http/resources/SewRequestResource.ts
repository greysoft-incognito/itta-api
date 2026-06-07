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
            notes: this.notes,
            images: this.images ?? [],
            attachedDesignIds: this.attachedDesignIds ?? [],
            attachedFabricId: this.attachedFabricId,
            attachedFabricTag: this.attachedFabricTag,
            attachedFabricImage: this.attachedFabricImage,
            fabricIntent: this.fabricIntent,
            fabric: this.fabric,
            color: this.color,
            occasion: this.occasion,
            budgetMin: this.budgetMin,
            budgetMax: this.budgetMax,
            status: this.statu,
            location: this.location,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
