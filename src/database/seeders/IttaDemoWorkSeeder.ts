import { json, persist } from './IttaDemoSeederSupport'

import { Bid } from 'src/app/models/Bid'
import { BidFactory } from '../factories/BidFactory'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Design } from 'src/app/models/Design'
import { Fabric } from 'src/app/models/Fabric'
import { Job } from 'src/app/models/Job'
import { JobFactory } from '../factories/JobFactory'
import { Seeder } from '@arkstack/database'
import { SewRequest } from 'src/app/models/SewRequest'
import { SewRequestFactory } from '../factories/SewRequestFactory'
import { User } from 'src/app/models/User'

const requests = [
    ['Wedding Guest Dress', 'Lace fabric with gold accents.', 'Ankara Lace', 'Navy / Gold', 'Wedding', 30000, 90000, 'open', 'Lagos', ['DES-114233'], 'FAB-445122', 'creator_source'],
    ['Corporate Power Suit', 'Two-piece suit with clean silhouette and soft shoulder line.', 'Tweed Charcoal', 'Charcoal', 'Corporate', 65000, 130000, 'matched', 'Abuja', ['DES-510993'], 'FAB-902311', 'market_purchase'],
    ['Reception Gown Alteration', 'Adjust bodice fit and shorten hem for evening reception.', 'Lace Floral Gold', 'Ivory / Gold', 'Wedding', 25000, 60000, 'open', 'Lagos', ['DES-778120'], 'FAB-998321', 'creator_source'],
    ['Family Event Kaftan Set', 'Matching kaftan concept for two adults and one child.', 'Adire Indigo', 'Indigo', 'Family Event', 50000, 110000, 'open', 'Ibadan', ['DES-330941', 'DES-220511'], 'FAB-774512', 'client_upload'],
    ['Weekend Casual Set', 'Relaxed weekend set, breathable and easy fit.', 'Crepe Olive', 'Olive', 'Casual', 28000, 75000, 'matched', 'Port Harcourt', ['DES-118702'], 'FAB-620118', 'market_purchase'],
] as const

const bids = [
    ['Wedding Guest Dress', 'esther@example.com', 85000, 14, 'Can deliver with two fittings included.', false],
    ['Wedding Guest Dress', 'kelechi@example.com', 78000, 18, 'Includes fabric sourcing from market.', true],
    ['Corporate Power Suit', 'ify@example.com', 118000, 24, 'Structured workwear finish with fittings.', false],
    ['Weekend Casual Set', 'kelechi@example.com', 68000, 14, 'Clean casual finish with market fabric pickup.', false],
    ['Reception Gown Alteration', 'zainab@example.com', 55000, 24, 'Bridal lace adjustments with one fitting.', false],
    ['Corporate Power Suit', 'esther@example.com', 125000, 17, 'Office capsule set with premium finishing.', false],
    ['Weekend Casual Set', 'ify@example.com', 72000, 15, 'Modern co-ord with relaxed streetwear cut.', false],
    ['Family Event Kaftan Set', 'zainab@example.com', 105000, 18, 'Family set with coordinated traditional details.', false],
] as const

const jobs = [
    ['Custom Ankara Dress', 'in_progress', '2026-01-10', '2026-02-05', '2026-02-10', 65, 'esther@example.com', 20, '2026-02-05', 0],
    ['Reception Lace Gown', 'ready_for_fitting', '2026-01-14', '2026-02-08', '2026-02-12', 82, 'zainab@example.com', 18, '2026-02-08', 1],
    ['Corporate Two-Piece Set', 'in_progress', '2026-01-20', '2026-02-16', '2026-02-19', 48, 'ify@example.com', 24, '2026-02-16', 2],
    ['Weekend Kaftan Alteration', 'pending', '2026-01-28', '2026-02-18', '2026-02-22', 15, 'kelechi@example.com', 14, '2026-02-18', 3],
    ['Bridal Reception Gown', 'completed', '2025-11-03', '2025-11-27', '2025-11-30', 100, 'zainab@example.com', 24, '2025-11-27', 4],
    ['Office Capsule Set', 'completed', '2025-12-01', '2025-12-18', '2025-12-21', 100, 'esther@example.com', 17, '2025-12-18', 5],
    ['Streetwear Co-ord', 'completed', '2025-12-05', '2025-12-20', '2025-12-23', 100, 'ify@example.com', 15, '2025-12-20', 6],
    ['Traditional Family Set', 'completed', '2025-12-10', '2025-12-28', '2025-12-31', 100, 'zainab@example.com', 18, '2025-12-28', 7],
] as const

export class IttaDemoWorkSeeder extends Seeder {
    public async run (): Promise<void> {
        await SewRequest.transaction(async () => {
            const amina = await User.query().where({ email: 'amina@example.com' }).firstOrFail()
            const aminaProfile = await ClientProfile.query().where({ userId: amina.id }).firstOrFail()

            for (const seed of requests) {
                const [title, notes, fabric, color, occasion, budgetMin, budgetMax, status, location, designTags, fabricTag, fabricIntent] = seed
                const attachedFabric = await Fabric.query().where({ tag: fabricTag }).firstOrFail()
                const attachedDesignIds = await Promise.all(designTags.map(async tag => {
                    return (await Design.query().where({ tag }).firstOrFail()).id
                }))
                const attributes = {
                    userId: amina.id,
                    title,
                    notes,
                    fabric,
                    color,
                    occasion,
                    budgetMin,
                    budgetMax,
                    status,
                    location,
                    attachedDesignIds: json(attachedDesignIds),
                    attachedFabricId: attachedFabric.id,
                    attachedFabricTag: attachedFabric.tag,
                    fabricIntent,
                }
                const existing = await SewRequest.query().where({ userId: amina.id, title }).first()
                await persist(existing, attributes, async () => {
                    return await SewRequest.factory<SewRequestFactory>().create(attributes as never)
                })
            }

            const seededBids: Bid[] = []
            for (const seed of bids) {
                const [requestTitle, creatorEmail, amount, durationDays, message, viewedByClient] = seed
                const request = await SewRequest.query()
                    .where({ userId: amina.id, title: requestTitle })
                    .firstOrFail()
                const creator = await User.query().where({ email: creatorEmail }).firstOrFail()
                const profile = await CreatorProfile.query().where({ userId: creator.id }).firstOrFail()
                const attributes = {
                    requestId: request.id,
                    creatorId: profile.id,
                    creatorName: creator.name,
                    amount,
                    durationDays,
                    message,
                    viewedByClient,
                }
                const existing = await Bid.query()
                    .where({ requestId: request.id, creatorId: profile.id })
                    .first()
                seededBids.push(await persist(existing, attributes, async () => {
                    return await Bid.factory<BidFactory>().create(attributes as never)
                }))
            }

            for (const seed of jobs) {
                const [title, status, startDate, dueDate, hardStopDate, progress, creatorEmail, durationDays, endDate, bidIndex] = seed
                const creator = await User.query().where({ email: creatorEmail }).firstOrFail()
                const profile = await CreatorProfile.query().where({ userId: creator.id }).firstOrFail()
                const selectedBid = seededBids[bidIndex]!
                const attributes = {
                    title,
                    status,
                    startDate,
                    dueDate,
                    hardStopDate,
                    progress,
                    clientName: amina.name,
                    creatorName: creator.name,
                    durationDays,
                    endDate,
                    selectedBidId: selectedBid.id,
                    clientId: aminaProfile.id,
                    creatorId: profile.id,
                    progressUpdates: json(progress === 100
                        ? [{ preset: 'Delivered and completed', createdAt: endDate }]
                        : []),
                }
                const existing = await Job.query().where({ selectedBidId: selectedBid.id }).first()
                await persist(existing, attributes, async () => {
                    return await Job.factory<JobFactory>().create(attributes as never)
                })
            }

        })
    }
}
