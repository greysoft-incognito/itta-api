import { CastMap, Model } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'

import { HasFashionId } from '@app/traits/HasFashionId'
import { MoneyCast } from './Casts/MoneyCast'
import { Rider } from './Rider'
import { ShipmentEvent } from './ShipmentEvent'

/** One physical journey. The first four are rider-carried in v1. */
export type DeliveryLeg =
    | 'fabric-to-tailor'
    | 'garment-to-client'
    | 'rental-out'
    | 'rental-return'
    | 'parcel-to-buyer'

export type ShipmentProvider = 'itta-rider' | 'self-declared' | 'third-party'

export type ShipmentStatus =
    | 'draft' | 'unassigned' | 'assigned' | 'picked-up'
    | 'in-transit' | 'delivered' | 'failed' | 'cancelled'

/** One end of a shipment: who hands over, or who receives. */
export interface ShipmentParty {
    role: 'client' | 'tailor' | 'seller' | 'rider'
    id: string
    name: string
    phone?: string | null
    address?: Record<string, unknown> | null
    directions?: string | null
}

/**
 * Evidence captured at a handover. REQUIRED on both rental legs — the deposit
 * and damage-claim window turn on the item's condition leaving versus coming
 * back — and optional elsewhere.
 */
export interface ProofOfDelivery {
    capturedAt: string
    /** Uploaded media ids. */
    photos: string[]
    recipientName?: string | null
    note?: string | null
    /** Where the device was, when it allowed it. Never required. */
    lat?: number | null
    lng?: number | null
}

/** Legs whose handover evidence is enforced server-side. */
const PROOF_REQUIRED_LEGS: DeliveryLeg[] = ['rental-out', 'rental-return']

/** Terminal statuses — a shipment in one of these accepts no further transition. */
const TERMINAL: ShipmentStatus[] = ['delivered', 'failed', 'cancelled']

/**
 * The lifecycle, as an explicit adjacency map. Keeping it declarative (rather
 * than scattered `if`s across controllers) is what lets a third-party courier
 * arrive later as a new `provider` without re-cutting the state machine.
 */
const TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
    'draft': ['unassigned', 'cancelled'],
    'unassigned': ['assigned', 'cancelled'],
    'assigned': ['picked-up', 'unassigned', 'failed', 'cancelled'],
    'picked-up': ['in-transit', 'delivered', 'failed'],
    'in-transit': ['delivered', 'failed'],
    'delivered': [],
    'failed': [],
    'cancelled': [],
}

/**
 * Shipment
 *
 * One physical journey: an item, a pickup, a dropoff, one accountable party.
 * Exactly one of `orderId | rentalId | marketplaceOrderId` names what is being
 * moved. Party rows are JSON snapshots, not FKs — a rider must be able to work
 * from the name/phone/directions agreed at creation even if the profile or
 * address changes afterwards.
 *
 * Money is whole naira (MoneyCast), and `riderFee` is a COMPONENT of what the
 * customer pays: `shippingFee = riderFee + platformFee`.
 */
export class Shipment extends use(HasFashionId, Model) {
    protected static table = 'shipments'

    declare id: string
    declare leg: DeliveryLeg
    declare provider: ShipmentProvider
    declare status: ShipmentStatus
    declare orderId?: string | null
    declare rentalId?: string | null
    declare marketplaceOrderId?: string | null
    declare itemSummary: string
    declare pickup: ShipmentParty
    declare dropoff: ShipmentParty
    declare rider?: ShipmentParty | null
    declare riderId?: string | null
    declare riderFee: number
    declare platformFee: number
    declare distanceKm?: number | null
    declare city?: string | null
    declare requestedAt?: string | null
    declare assignedAt?: string | null
    declare pickedUpAt?: string | null
    declare deliveredAt?: string | null
    declare dueBy?: string | null
    declare proofPickup?: ProofOfDelivery | null
    declare proofDropoff?: ProofOfDelivery | null
    declare failureReason?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        orderId: 'order_id',
        rentalId: 'rental_id',
        marketplaceOrderId: 'marketplace_order_id',
        itemSummary: 'item_summary',
        riderId: 'rider_id',
        riderFee: 'rider_fee',
        platformFee: 'platform_fee',
        distanceKm: 'distance_km',
        requestedAt: 'requested_at',
        assignedAt: 'assigned_at',
        pickedUpAt: 'picked_up_at',
        deliveredAt: 'delivered_at',
        dueBy: 'due_by',
        proofPickup: 'proof_pickup',
        proofDropoff: 'proof_dropoff',
        failureReason: 'failure_reason',
    }

    protected override casts: CastMap = {
        riderFee: MoneyCast,
        platformFee: MoneyCast,
        pickup: 'json',
        dropoff: 'json',
        rider: 'json',
        proofPickup: 'json',
        proofDropoff: 'json',
    }

    protected static boot () {
        callTraitMethods(Shipment, 'boot')
    }

    events () {
        return this.hasMany(ShipmentEvent, 'shipmentId', 'id')
    }

    riderAccount () {
        return this.belongsTo(Rider, 'riderId', 'id')
    }

    /** Whether `next` is a legal move from the current status. */
    canTransitionTo (next: ShipmentStatus): boolean {
        return (TRANSITIONS[this.status] ?? []).includes(next)
    }

    isTerminal (): boolean {
        return TERMINAL.includes(this.status)
    }

    /** Rental legs must carry handover photos at both ends. */
    proofRequired (): boolean {
        return PROOF_REQUIRED_LEGS.includes(this.leg)
    }

    /** What the customer is charged for this run: the rider's cut plus Itta's margin. */
    shippingFee (): number {
        return Number(this.riderFee ?? 0) + Number(this.platformFee ?? 0)
    }
}
