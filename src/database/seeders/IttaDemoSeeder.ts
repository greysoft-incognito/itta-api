import { Activity } from 'src/app/models/Activity'
import { ActivityFactory } from '../factories/ActivityFactory'
import { Bid } from 'src/app/models/Bid'
import { BidFactory } from '../factories/BidFactory'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { DB, Model, Seeder } from '@arkstack/database'
import { Design } from 'src/app/models/Design'
import { DesignFactory } from '../factories/DesignFactory'
import { Fabric } from 'src/app/models/Fabric'
import { FabricFactory } from '../factories/FabricFactory'
import { Job } from 'src/app/models/Job'
import { JobFactory } from '../factories/JobFactory'
import { Measurement } from 'src/app/models/Measurement'
import { MeasurementFactory } from '../factories/MeasurementFactory'
import { SewRequest } from 'src/app/models/SewRequest'
import { SewRequestFactory } from '../factories/SewRequestFactory'
import { User } from 'src/app/models/User'
import { UserFactory } from '../factories/UserFactory'
import { UserNotification } from 'src/app/models/UserNotification'
import { UserNotificationFactory } from '../factories/UserNotificationFactory'

type CreatorKey = 'esther' | 'zainab' | 'kelechi' | 'adekunle' | 'ify'
const json = (value: unknown) => JSON.stringify(value)

interface CreatorSeed {
    firstName: string
    lastName: string
    email: string
    location: string
    rating: number
    reviewCount: number
    completedJobs: number
    avgTurnaroundDays: number
    reliabilityScore: number
    followerCount: number
    startingPrice: number
    verified: boolean
    specialisms: string[]
    bio: string
}

const creatorSeeds: Record<CreatorKey, CreatorSeed> = {
    esther: {
        firstName: 'Esther',
        lastName: 'Adebayo',
        email: 'esther@example.com',
        location: 'Lagos, Nigeria',
        rating: 4.9,
        reviewCount: 127,
        completedJobs: 94,
        avgTurnaroundDays: 14,
        reliabilityScore: 96,
        followerCount: 1240,
        startingPrice: 15000,
        verified: true,
        specialisms: ['Ankara', 'Bridal'],
        bio: 'Custom tailoring and ready-made outfits.',
    },
    zainab: {
        firstName: 'Zainab',
        lastName: 'Yusuf',
        email: 'zainab@example.com',
        location: 'Lagos, Nigeria',
        rating: 4.7,
        reviewCount: 104,
        completedJobs: 81,
        avgTurnaroundDays: 18,
        reliabilityScore: 95,
        followerCount: 970,
        startingPrice: 18000,
        verified: true,
        specialisms: ['Bridal', 'Lace'],
        bio: 'Bridal couture and premium lace.',
    },
    kelechi: {
        firstName: 'Kelechi',
        lastName: 'Anozie',
        email: 'kelechi@example.com',
        location: 'Ibadan, Nigeria',
        rating: 4.8,
        reviewCount: 89,
        completedJobs: 72,
        avgTurnaroundDays: 16,
        reliabilityScore: 93,
        followerCount: 840,
        startingPrice: 12000,
        verified: true,
        specialisms: ['Casual', 'Corporate'],
        bio: 'Everyday tailoring with clean finish.',
    },
    adekunle: {
        firstName: 'Adekunle',
        lastName: 'Bello',
        email: 'adekunle@example.com',
        location: 'Abuja, Nigeria',
        rating: 4.6,
        reviewCount: 61,
        completedJobs: 49,
        avgTurnaroundDays: 17,
        reliabilityScore: 91,
        followerCount: 530,
        startingPrice: 10000,
        verified: false,
        specialisms: ['Traditional'],
        bio: 'Classic traditional outfits.',
    },
    ify: {
        firstName: 'Ify',
        lastName: 'Okoro',
        email: 'ify@example.com',
        location: 'Port Harcourt, Nigeria',
        rating: 4.9,
        reviewCount: 118,
        completedJobs: 90,
        avgTurnaroundDays: 15,
        reliabilityScore: 97,
        followerCount: 1110,
        startingPrice: 14000,
        verified: true,
        specialisms: ['Street', 'Ready-to-wear'],
        bio: 'Modern streetwear tailoring.',
    },
}

export class IttaDemoSeeder extends Seeder {
    public async run (): Promise<void> {
        await DB.transaction(async () => {
            const amina = await this.user({
                firstName: 'Amina',
                lastName: 'Okoye',
                email: 'amina@example.com',
                phone: null,
                role: 'client',
            })
            const aminaProfile = await this.clientProfile({
                userId: amina.id,
                location: 'Lagos, Nigeria',
                gender: 'female',
                followerCount: 42,
                onboardingCompletedAt: new Date('2025-09-01T00:00:00.000Z'),
            })

            const creators = {} as Record<CreatorKey, { user: User, profile: CreatorProfile }>

            for (const [key, seed] of Object.entries(creatorSeeds) as [CreatorKey, CreatorSeed][]) {
                const user = await this.user({
                    firstName: seed.firstName,
                    lastName: seed.lastName,
                    email: seed.email,
                    phone: null,
                    role: 'creator',
                })
                const profile = await this.creatorProfile({
                    userId: user.id,
                    location: seed.location,
                    rating: seed.rating,
                    reviewCount: seed.reviewCount,
                    completedJobs: seed.completedJobs,
                    avgTurnaroundDays: seed.avgTurnaroundDays,
                    reliabilityScore: seed.reliabilityScore,
                    followerCount: seed.followerCount,
                    startingPrice: seed.startingPrice,
                    verified: seed.verified,
                    specialisms: json(seed.specialisms),
                    bio: seed.bio,
                    onboardingCompletedAt: new Date('2025-04-01T00:00:00.000Z'),
                })

                creators[key] = { user, profile }
            }

            const designSeeds = [
                ['esther', 'Ankara Suit Jacket', 45000, 4.7, 128, 'men', 'Lagos', 'Traditional', ['S', 'M', 'L'], 1011, 0.83, 'DES-114233', 'Structured Ankara jacket with modern lapel.'],
                ['kelechi', 'Casual Kaftan', 38000, 4.6, 95, 'men', 'Ibadan', 'Casual', ['M', 'L', 'XL'], 1025, 0.7, 'DES-882901', 'Relaxed kaftan with bold print.'],
                ['zainab', 'Minimal Linen Set', 52000, 4.8, 64, 'women', 'Abuja', 'Formal', ['S', 'M'], 1005, 0.77, 'DES-553781', 'Clean linen set with structured finish.'],
                ['ify', 'Streetwear Co-ord', 41000, 4.5, 142, 'unisex', 'Lagos', 'Street', ['M', 'L', 'XL'], 1047, 0.67, 'DES-671204', 'Relaxed streetwear co-ord with tapered fit.'],
                ['esther', 'Classic Two-Piece', 47000, 4.4, 88, 'men', 'Lagos', 'Formal', ['S', 'M', 'L'], 1050, 0.71, 'DES-990114', 'Structured two-piece set with refined collar.'],
                ['zainab', 'Weekend Kaftan', 36000, 4.3, 57, 'women', 'Ibadan', 'Casual', ['M', 'L'], 1062, 0.79, 'DES-330941', 'Lightweight kaftan with easy fit.'],
                ['ify', 'Ankara Midi Dress', 52000, 4.7, 173, 'women', 'Abuja', 'Traditional', ['S', 'M', 'L'], 1074, 0.73, 'DES-441207', 'Midi dress with classic Ankara print.'],
                ['esther', 'Tailored Work Set', 61000, 4.9, 64, 'women', 'Lagos', 'Formal', ['S', 'M'], 1084, 0.67, 'DES-551882', 'Clean lines for office-ready tailoring.'],
                ['zainab', 'Bridal Lace Gown', 120000, 4.8, 36, 'women', 'Lagos', 'Bridal', ['M', 'L'], 1080, 0.61, 'DES-883402', 'Full-length lace gown with fitted bodice.'],
                ['kelechi', 'Relaxed Linen Shirt', 29000, 4.2, 112, 'men', 'Ibadan', 'Casual', ['M', 'L', 'XL'], 1081, 0.81, 'DES-663908', 'Breathable linen shirt with minimal detailing.'],
                ['adekunle', 'Kids Ankara Set', 18000, 4.6, 41, 'kids', 'Lagos', 'Traditional', ['XS', 'S'], 1069, 0.77, 'DES-220511', 'Two-piece Ankara set tailored for kids.'],
                ['adekunle', 'Kids Casual Set', 15000, 4.4, 29, 'kids', 'Ibadan', 'Casual', ['XS', 'S'], 1021, 0.73, 'DES-771902', 'Comfortable casual set for everyday wear.'],
                ['zainab', 'Velvet Evening Dress', 88000, 4.7, 52, 'women', 'Lagos', 'Formal', ['S', 'M'], 1038, 0.67, 'DES-441900', 'Deep velvet dress with elegant drape.'],
                ['ify', 'Minimal Two-Piece Set', 54000, 4.5, 68, 'unisex', 'Abuja', 'Casual', ['M', 'L'], 1044, 0.77, 'DES-118702', 'Minimal co-ord with relaxed fit.'],
                ['esther', 'Corporate Shift Dress', 62000, 4.8, 94, 'women', 'Lagos', 'Formal', ['S', 'M', 'L'], 1052, 0.73, 'DES-510993', 'Clean shift dress for office wear.'],
                ['kelechi', 'Textured Kaftan', 39000, 4.3, 61, 'men', 'Ibadan', 'Traditional', ['M', 'L', 'XL'], 1066, 0.79, 'DES-668200', 'Textured kaftan with contrast collar.'],
                ['zainab', 'Bridal Reception Gown', 135000, 4.9, 22, 'women', 'Abuja', 'Bridal', ['M', 'L'], 1070, 0.61, 'DES-778120', 'Reception gown with hand-finished lace.'],
                ['ify', 'Relaxed Work Shirt', 27000, 4.4, 104, 'men', 'Lagos', 'Corporate', ['M', 'L', 'XL'], 1081, 0.81, 'DES-320145', 'Lightweight shirt with soft structure.'],
                ['esther', 'Weekend Maxi Dress', 46000, 4.6, 73, 'women', 'Port Harcourt', 'Casual', ['S', 'M', 'L'], 1087, 0.71, 'DES-104590', 'Soft maxi dress for weekend styling.'],
                ['adekunle', 'Kids Linen Set', 17000, 4.5, 35, 'kids', 'Lagos', 'Casual', ['XS', 'S'], 1088, 0.77, 'DES-209610', 'Light linen set for kids.'],
            ] as const

            const designs = await Promise.all(designSeeds.map(async (seed) => {
                const [creatorKey, title, price, rating, sewedCount, audience, location, category, sizes, imageId, imageRatio, tag, description] = seed
                const creator = creators[creatorKey]
                const imageUrl = `https://picsum.photos/id/${imageId}/600/820`

                return await this.design({
                    userId: creator.user.id,
                    designerName: creator.user.name,
                    title,
                    price,
                    rating,
                    sewedCount,
                    audience,
                    location,
                    category,
                    sizes: json(sizes),
                    imageUrl,
                    imageRatio,
                    tag,
                    description,
                    images: json([imageUrl]),
                })
            }))

            const fabricSeeds = [
                ['Ankara Print Classic', 'FAB-445122', 1067, 12000, ['Ankara', 'Cotton'], 'Bold print cotton fabric for formal wear.', true],
                ['Lace Floral Gold', 'FAB-998321', 1025, 18000, ['Lace', 'Premium'], 'Floral lace with gold thread.', false],
                ['Cotton Poplin White', 'FAB-337420', 1060, 9000, ['Cotton', 'Everyday'], 'Crisp poplin suitable for shirts and dresses.', true],
                ['Silk Satin Blush', 'FAB-551209', 1084, 24000, ['Silk', 'Premium'], 'Smooth satin with soft drape.', false],
                ['Adire Indigo', 'FAB-774512', 1018, 15000, ['Adire', 'Traditional'], 'Hand-dyed indigo fabric with bold motifs.', false],
                ['Crepe Olive', 'FAB-620118', 1033, 13000, ['Crepe', 'Lightweight'], 'Light crepe with gentle texture.', true],
                ['Tweed Charcoal', 'FAB-902311', 1057, 22000, ['Tweed', 'Corporate'], 'Structured tweed for jackets and skirts.', false],
                ['Organza Silver', 'FAB-447610', 1027, 26000, ['Organza', 'Bridal'], 'Sheer organza for layered gowns.', false],
            ] as const

            const fabrics = await Promise.all(fabricSeeds.map(async (seed) => {
                const [name, tag, imageId, pricePerUnit, tags, description, isBookmarked] = seed

                return await this.fabric({
                    userId: amina.id,
                    name,
                    tag,
                    imageUrl: `https://picsum.photos/id/${imageId}/600/600`,
                    pricePerUnit,
                    tags: json(tags),
                    description,
                    isBookmarked,
                })
            }))

            const requestSeeds = [
                ['Wedding Guest Dress', 'Lace fabric with gold accents.', 'Ankara Lace', 'Navy / Gold', 'Wedding', 30000, 90000, 'open', 'Lagos', [0], 0, 'creator_source'],
                ['Corporate Power Suit', 'Two-piece suit with clean silhouette and soft shoulder line.', 'Tweed Charcoal', 'Charcoal', 'Corporate', 65000, 130000, 'matched', 'Abuja', [14], 6, 'market_purchase'],
                ['Reception Gown Alteration', 'Adjust bodice fit and shorten hem for evening reception.', 'Lace Floral Gold', 'Ivory / Gold', 'Wedding', 25000, 60000, 'open', 'Lagos', [16], 1, 'creator_source'],
                ['Family Event Kaftan Set', 'Matching kaftan concept for two adults and one child.', 'Adire Indigo', 'Indigo', 'Family Event', 50000, 110000, 'open', 'Ibadan', [5, 10], 4, 'client_upload'],
                ['Weekend Casual Set', 'Relaxed weekend set, breathable and easy fit.', 'Crepe Olive', 'Olive', 'Casual', 28000, 75000, 'matched', 'Port Harcourt', [13], 5, 'market_purchase'],
            ] as const

            const requests = await Promise.all(requestSeeds.map(async (seed) => {
                const [title, notes, fabric, color, occasion, budgetMin, budgetMax, status, location, designIndexes, fabricIndex, fabricIntent] = seed
                const attachedFabric = fabrics[fabricIndex]!

                return await this.sewRequest({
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
                    attachedDesignIds: json(designIndexes.map(index => designs[index]!.id)),
                    attachedFabricId: attachedFabric.id,
                    attachedFabricTag: attachedFabric.tag,
                    fabricIntent,
                })
            }))

            const bidSeeds = [
                [0, 'esther', 85000, 14, 'Can deliver with two fittings included.', false],
                [0, 'kelechi', 78000, 18, 'Includes fabric sourcing from market.', true],
                [1, 'ify', 118000, 24, 'Structured workwear finish with fittings.', false],
                [4, 'kelechi', 68000, 14, 'Clean casual finish with market fabric pickup.', false],
                [2, 'zainab', 55000, 24, 'Bridal lace adjustments with one fitting.', false],
                [1, 'esther', 125000, 17, 'Office capsule set with premium finishing.', false],
                [4, 'ify', 72000, 15, 'Modern co-ord with relaxed streetwear cut.', false],
                [3, 'zainab', 105000, 18, 'Family set with coordinated traditional details.', false],
            ] as const

            const bids = await Promise.all(bidSeeds.map(async (seed) => {
                const [requestIndex, creatorKey, amount, durationDays, message, viewedByClient] = seed
                const creator = creators[creatorKey]

                return await this.bid({
                    requestId: requests[requestIndex]!.id,
                    creatorId: creator.profile.id,
                    creatorName: creator.user.name,
                    amount,
                    durationDays,
                    message,
                    viewedByClient,
                })
            }))

            const jobSeeds = [
                ['Custom Ankara Dress', 'in_progress', '2026-01-10', '2026-02-05', '2026-02-10', 65, 'esther', 20, '2026-02-05', 0],
                ['Reception Lace Gown', 'ready_for_fitting', '2026-01-14', '2026-02-08', '2026-02-12', 82, 'zainab', 18, '2026-02-08', 1],
                ['Corporate Two-Piece Set', 'in_progress', '2026-01-20', '2026-02-16', '2026-02-19', 48, 'ify', 24, '2026-02-16', 2],
                ['Weekend Kaftan Alteration', 'pending', '2026-01-28', '2026-02-18', '2026-02-22', 15, 'kelechi', 14, '2026-02-18', 3],
                ['Bridal Reception Gown', 'completed', '2025-11-03', '2025-11-27', '2025-11-30', 100, 'zainab', 24, '2025-11-27', 4],
                ['Office Capsule Set', 'completed', '2025-12-01', '2025-12-18', '2025-12-21', 100, 'esther', 17, '2025-12-18', 5],
                ['Streetwear Co-ord', 'completed', '2025-12-05', '2025-12-20', '2025-12-23', 100, 'ify', 15, '2025-12-20', 6],
                ['Traditional Family Set', 'completed', '2025-12-10', '2025-12-28', '2025-12-31', 100, 'zainab', 18, '2025-12-28', 7],
            ] as const

            const jobs = await Promise.all(jobSeeds.map(async (seed) => {
                const [title, status, startDate, dueDate, hardStopDate, progress, creatorKey, durationDays, endDate, bidIndex] = seed
                const creator = creators[creatorKey]

                return await this.job({
                    title,
                    status,
                    startDate,
                    dueDate,
                    hardStopDate,
                    progress,
                    clientName: amina.name,
                    creatorName: creator.user.name,
                    durationDays,
                    endDate,
                    selectedBidId: bids[bidIndex]!.id,
                    clientId: aminaProfile.id,
                    creatorId: creator.profile.id,
                    progressUpdates: json(progress === 100
                        ? [{ preset: 'Delivered and completed', createdAt: endDate }]
                        : []),
                })
            }))

            await this.measurement({
                userId: amina.id,
                label: 'Default Set',
                code: 'ITT-7F2A',
                values: json({
                    chest: 34,
                    waist: 28,
                    hips: 38,
                    sleeve: 23,
                    shoulder: 15,
                    trouserLength: 40,
                }),
            })

            await Promise.all([
                this.notification({
                    userId: creators.esther.user.id,
                    type: 'BID_VIEWED',
                    title: 'Bid viewed',
                    description: 'Your bid on Wedding Guest Dress was viewed.',
                    meta: json({ bidId: bids[1]!.id, requestId: requests[0]!.id }),
                }),
                this.notification({
                    userId: amina.id,
                    type: 'JOB_UPDATE',
                    title: 'Progress update',
                    description: 'Fabric has been sourced for Custom Ankara Dress.',
                    meta: json({ jobId: jobs[0]!.id }),
                }),
                this.activity({
                    userId: amina.id,
                    type: 'REQUEST_CREATED',
                    title: 'Request created',
                    description: requests[0]!.title,
                    icon: 'assignment',
                    meta: json({ requestId: requests[0]!.id }),
                }),
                this.activity({
                    userId: amina.id,
                    type: 'BID_RECEIVED',
                    title: 'New bid received',
                    description: `${creators.esther.user.name} placed a bid`,
                    icon: 'local_offer',
                    meta: json({ bidId: bids[0]!.id, requestId: requests[0]!.id }),
                }),
                this.activity({
                    userId: amina.id,
                    type: 'JOB_PROGRESS_UPDATED',
                    title: 'Progress update',
                    description: `Fabric sourced for ${jobs[0]!.title}`,
                    icon: 'timeline',
                    meta: json({ jobId: jobs[0]!.id }),
                }),
            ])
        })
    }

    private async persist<TModel extends Model> (
        existing: TModel | null,
        attributes: Record<string, any>,
        create: () => Promise<TModel>,
    ): Promise<TModel> {
        if (!existing) return await create()

        await existing.fill(attributes).save()

        return existing
    }

    private async user (attributes: Record<string, any>) {
        const existing = await User.query().where({ email: attributes.email }).first()

        return await this.persist(existing, attributes, async () => {
            return await User.factory<UserFactory>().create(attributes)
        })
    }

    private async clientProfile (attributes: Record<string, any>) {
        const existing = await ClientProfile.query().where({ userId: attributes.userId }).first()

        return await this.persist(existing, attributes, async () => {
            return await ClientProfile.factory().create(attributes)
        })
    }

    private async creatorProfile (attributes: Record<string, any>) {
        const existing = await CreatorProfile.query().where({ userId: attributes.userId }).first()

        return await this.persist(existing, attributes, async () => {
            return await CreatorProfile.factory().create(attributes)
        })
    }

    private async design (attributes: Record<string, any>) {
        const existing = await Design.query().where({ tag: attributes.tag }).first()

        return await this.persist(existing, attributes, async () => {
            return await Design.factory<DesignFactory>().create(attributes)
        })
    }

    private async fabric (attributes: Record<string, any>) {
        const existing = await Fabric.query().where({ tag: attributes.tag }).first()

        return await this.persist(existing, attributes, async () => {
            return await Fabric.factory<FabricFactory>().create(attributes)
        })
    }

    private async sewRequest (attributes: Record<string, any>) {
        const existing = await SewRequest.query()
            .where({ userId: attributes.userId, title: attributes.title })
            .first()

        return await this.persist(existing, attributes, async () => {
            return await SewRequest.factory<SewRequestFactory>().create(attributes)
        })
    }

    private async bid (attributes: Record<string, any>) {
        const existing = await Bid.query()
            .where({ requestId: attributes.requestId, creatorId: attributes.creatorId })
            .first()

        return await this.persist(existing, attributes, async () => {
            return await Bid.factory<BidFactory>().create(attributes)
        })
    }

    private async job (attributes: Record<string, any>) {
        const existing = await Job.query().where({ selectedBidId: attributes.selectedBidId }).first()

        return await this.persist(existing, attributes, async () => {
            return await Job.factory<JobFactory>().create(attributes)
        })
    }

    private async measurement (attributes: Record<string, any>) {
        const existing = await Measurement.query().where({ code: attributes.code }).first()

        return await this.persist(existing, attributes, async () => {
            return await Measurement.factory<MeasurementFactory>().create(attributes)
        })
    }

    private async notification (attributes: Record<string, any>) {
        const existing = await UserNotification.query()
            .where({ userId: attributes.userId, type: attributes.type, title: attributes.title })
            .first()

        return await this.persist(existing, attributes, async () => {
            return await UserNotification.factory<UserNotificationFactory>().create(attributes)
        })
    }

    private async activity (attributes: Record<string, any>) {
        const existing = await Activity.query()
            .where({ userId: attributes.userId, type: attributes.type, title: attributes.title })
            .first()

        return await this.persist(existing, attributes, async () => {
            return await Activity.factory<ActivityFactory>().create(attributes)
        })
    }
}
