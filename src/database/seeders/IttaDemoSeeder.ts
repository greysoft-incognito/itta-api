import { Activity } from 'src/app/models/Activity'
import { Bid } from 'src/app/models/Bid'
import { CustomerProfile } from 'src/app/models/CustomerProfile'
import { Design } from 'src/app/models/Design'
import { Fabric } from 'src/app/models/Fabric'
import { FashioneerProfile } from 'src/app/models/FashioneerProfile'
import { Job } from 'src/app/models/Job'
import { Measurement } from 'src/app/models/Measurement'
import { Seeder } from '@arkstack/database'
import { SewRequest } from 'src/app/models/SewRequest'
import { UserNotification } from 'src/app/models/UserNotification'

const id = (group: string, value: number) => {
    return `00000000-0000-4000-${group}-${String(value).padStart(12, '0')}`
}

const userIds = {
    amina: id('8001', 1),
    esther: id('8001', 2),
    zainab: id('8001', 3),
    kelechi: id('8001', 4),
    adekunle: id('8001', 5),
    ify: id('8001', 6),
}

const profileIds = {
    amina: id('8002', 1),
    esther: id('8003', 1),
    kelechi: id('8003', 2),
    zainab: id('8003', 3),
    adekunle: id('8003', 4),
    ify: id('8003', 5),
}

const designId = (value: number) => id('8100', value)
const fabricId = (value: number) => id('8200', value)
const requestId = (value: number) => id('8300', value)
const bidId = (value: number) => id('8400', value)
const jobId = (value: number) => id('8500', value)
const measurementId = (value: number) => id('8600', value)
const notificationId = (value: number) => id('8700', value)
const activityId = (value: number) => id('8800', value)
const json = (value: unknown) => JSON.stringify(value)
const ownerIdForFashioneer = (name: string) => {
    if (name === 'Esther Adebayo') return userIds.esther
    if (name === 'Zainab Yusuf') return userIds.zainab
    if (name === 'Kelechi Anozie') return userIds.kelechi
    if (name === 'Adekunle Bello') return userIds.adekunle
    if (name === 'Ify Okoro') return userIds.ify

    return userIds.esther
}

export class IttaDemoSeeder extends Seeder {
    public async run (): Promise<void> {
        await CustomerProfile.query().upsert([
            {
                id: profileIds.amina,
                userId: userIds.amina,
                name: 'Amina Okoye',
                location: 'Lagos, Nigeria',
                email: 'amina@example.com',
                rating: 4.8,
                measurementCode: 'ITT-7F2A',
                gender: 'Female',
                countryRegion: 'Nigeria',
            },
        ], 'id')

        await FashioneerProfile.query().upsert([
            {
                id: profileIds.esther,
                userId: userIds.esther,
                name: 'Esther Adebayo',
                location: 'Lagos, Nigeria',
                email: 'esther@example.com',
                rating: 4.9,
                verified: true,
                specialties: json(['Ankara', 'Bridal']),
                serviceInfo: 'Custom tailoring and ready-made outfits.',
            },
            {
                id: profileIds.kelechi,
                userId: userIds.kelechi,
                name: 'Kelechi Anozie',
                location: 'Ibadan, Nigeria',
                email: 'kelechi@example.com',
                rating: 4.8,
                verified: true,
                specialties: json(['Casual', 'Corporate']),
                serviceInfo: 'Everyday tailoring with clean finish.',
            },
            {
                id: profileIds.zainab,
                userId: userIds.zainab,
                name: 'Zainab Yusuf',
                location: 'Lagos, Nigeria',
                email: 'zainab@example.com',
                rating: 4.7,
                verified: true,
                specialties: json(['Bridal', 'Lace']),
                serviceInfo: 'Bridal couture and premium lace.',
            },
            {
                id: profileIds.adekunle,
                userId: userIds.adekunle,
                name: 'Adekunle Bello',
                location: 'Abuja, Nigeria',
                email: 'adekunle@example.com',
                rating: 4.6,
                verified: false,
                specialties: json(['Traditional']),
                serviceInfo: 'Classic traditional outfits.',
            },
            {
                id: profileIds.ify,
                userId: userIds.ify,
                name: 'Ify Okoro',
                location: 'Port Harcourt, Nigeria',
                email: 'ify@example.com',
                rating: 4.9,
                verified: true,
                specialties: json(['Street', 'Ready-to-wear']),
                serviceInfo: 'Modern streetwear tailoring.',
            },
        ], 'id')

        await Design.query().upsert([
            this.design(1, 'Ankara Suit Jacket', 45000, 4.7, 128, 'men', 'Esther Adebayo', 'Lagos', 'Traditional', ['S', 'M', 'L'], 'https://picsum.photos/id/1011/600/720', 0.83, 'DES-114233', 'Structured Ankara jacket with modern lapel.', ['https://picsum.photos/id/1011/600/720', 'https://picsum.photos/id/1012/600/800']),
            this.design(2, 'Casual Kaftan', 38000, 4.6, 95, 'men', 'Kelechi Anozie', 'Ibadan', 'Casual', ['M', 'L', 'XL'], 'https://picsum.photos/id/1025/600/860', 0.7, 'DES-882901', 'Relaxed kaftan with bold print.', ['https://picsum.photos/id/1025/600/860']),
            this.design(3, 'Minimal Linen Set', 52000, 4.8, 64, 'women', 'Zainab Yusuf', 'Abuja', 'Formal', ['S', 'M'], 'https://picsum.photos/id/1005/600/780', 0.77, 'DES-553781', 'Clean linen set with structured finish.', ['https://picsum.photos/id/1005/600/780']),
            this.design(4, 'Streetwear Co-ord', 41000, 4.5, 142, 'unisex', 'Ify Okoro', 'Lagos', 'Street', ['M', 'L', 'XL'], 'https://picsum.photos/id/1047/600/900', 0.67, 'DES-671204', 'Relaxed streetwear co-ord with tapered fit.', ['https://picsum.photos/id/1047/600/900']),
            this.design(5, 'Classic Two-Piece', 47000, 4.4, 88, 'men', 'Esther Adebayo', 'Lagos', 'Formal', ['S', 'M', 'L'], 'https://picsum.photos/id/1050/600/840', 0.71, 'DES-990114', 'Structured two-piece set with refined collar.', ['https://picsum.photos/id/1050/600/840']),
            this.design(6, 'Weekend Kaftan', 36000, 4.3, 57, 'women', 'Zainab Yusuf', 'Ibadan', 'Casual', ['M', 'L'], 'https://picsum.photos/id/1062/600/760', 0.79, 'DES-330941', 'Lightweight kaftan with easy fit.', ['https://picsum.photos/id/1062/600/760']),
            this.design(7, 'Ankara Midi Dress', 52000, 4.7, 173, 'women', 'Ify Okoro', 'Abuja', 'Traditional', ['S', 'M', 'L'], 'https://picsum.photos/id/1074/600/820', 0.73, 'DES-441207', 'Midi dress with classic Ankara print.', ['https://picsum.photos/id/1074/600/820']),
            this.design(8, 'Tailored Work Set', 61000, 4.9, 64, 'women', 'Esther Adebayo', 'Lagos', 'Formal', ['S', 'M'], 'https://picsum.photos/id/1084/600/900', 0.67, 'DES-551882', 'Clean lines for office-ready tailoring.', ['https://picsum.photos/id/1084/600/900']),
            this.design(9, 'Bridal Lace Gown', 120000, 4.8, 36, 'women', 'Zainab Yusuf', 'Lagos', 'Bridal', ['M', 'L'], 'https://picsum.photos/id/1080/600/980', 0.61, 'DES-883402', 'Full-length lace gown with fitted bodice.', ['https://picsum.photos/id/1080/600/980']),
            this.design(10, 'Relaxed Linen Shirt', 29000, 4.2, 112, 'men', 'Kelechi Anozie', 'Ibadan', 'Casual', ['M', 'L', 'XL'], 'https://picsum.photos/id/1081/600/740', 0.81, 'DES-663908', 'Breathable linen shirt with minimal detailing.', ['https://picsum.photos/id/1081/600/740']),
            this.design(11, 'Kids Ankara Set', 18000, 4.6, 41, 'kids', 'Adekunle Bello', 'Lagos', 'Traditional', ['XS', 'S'], 'https://picsum.photos/id/1069/600/780', 0.77, 'DES-220511', 'Two-piece Ankara set tailored for kids.', ['https://picsum.photos/id/1069/600/780']),
            this.design(12, 'Kids Casual Set', 15000, 4.4, 29, 'kids', 'Adekunle Bello', 'Ibadan', 'Casual', ['XS', 'S'], 'https://picsum.photos/id/1021/600/820', 0.73, 'DES-771902', 'Comfortable casual set for everyday wear.', ['https://picsum.photos/id/1021/600/820']),
            this.design(13, 'Velvet Evening Dress', 88000, 4.7, 52, 'women', 'Zainab Yusuf', 'Lagos', 'Formal', ['S', 'M'], 'https://picsum.photos/id/1038/600/900', 0.67, 'DES-441900', 'Deep velvet dress with elegant drape.', ['https://picsum.photos/id/1038/600/900']),
            this.design(14, 'Minimal Two-Piece Set', 54000, 4.5, 68, 'unisex', 'Ify Okoro', 'Abuja', 'Casual', ['M', 'L'], 'https://picsum.photos/id/1044/600/780', 0.77, 'DES-118702', 'Minimal co-ord with relaxed fit.', ['https://picsum.photos/id/1044/600/780']),
            this.design(15, 'Corporate Shift Dress', 62000, 4.8, 94, 'women', 'Esther Adebayo', 'Lagos', 'Formal', ['S', 'M', 'L'], 'https://picsum.photos/id/1052/600/820', 0.73, 'DES-510993', 'Clean shift dress for office wear.', ['https://picsum.photos/id/1052/600/820']),
            this.design(16, 'Textured Kaftan', 39000, 4.3, 61, 'men', 'Kelechi Anozie', 'Ibadan', 'Traditional', ['M', 'L', 'XL'], 'https://picsum.photos/id/1066/600/760', 0.79, 'DES-668200', 'Textured kaftan with contrast collar.', ['https://picsum.photos/id/1066/600/760']),
            this.design(17, 'Bridal Reception Gown', 135000, 4.9, 22, 'women', 'Zainab Yusuf', 'Abuja', 'Bridal', ['M', 'L'], 'https://picsum.photos/id/1070/600/980', 0.61, 'DES-778120', 'Reception gown with hand-finished lace.', ['https://picsum.photos/id/1070/600/980']),
            this.design(18, 'Relaxed Work Shirt', 27000, 4.4, 104, 'men', 'Ify Okoro', 'Lagos', 'Corporate', ['M', 'L', 'XL'], 'https://picsum.photos/id/1081/600/740', 0.81, 'DES-320145', 'Lightweight shirt with soft structure.', ['https://picsum.photos/id/1081/600/740']),
            this.design(19, 'Weekend Maxi Dress', 46000, 4.6, 73, 'women', 'Esther Adebayo', 'Port Harcourt', 'Casual', ['S', 'M', 'L'], 'https://picsum.photos/id/1087/600/840', 0.71, 'DES-104590', 'Soft maxi dress for weekend styling.', ['https://picsum.photos/id/1087/600/840']),
            this.design(20, 'Kids Linen Set', 17000, 4.5, 35, 'kids', 'Adekunle Bello', 'Lagos', 'Casual', ['XS', 'S'], 'https://picsum.photos/id/1088/600/780', 0.77, 'DES-209610', 'Light linen set for kids.', ['https://picsum.photos/id/1088/600/780']),
        ], 'id')

        await Fabric.query().upsert([
            this.fabric(1, 'Ankara Print Classic', 'FAB-445122', 'https://picsum.photos/id/1067/600/600', 12000, ['Ankara', 'Cotton'], 'Bold print cotton fabric for formal wear.', true),
            this.fabric(2, 'Lace Floral Gold', 'FAB-998321', 'https://picsum.photos/id/1025/600/600', 18000, ['Lace', 'Premium'], 'Floral lace with gold thread.'),
            this.fabric(3, 'Cotton Poplin White', 'FAB-337420', 'https://picsum.photos/id/1060/600/600', 9000, ['Cotton', 'Everyday'], 'Crisp poplin suitable for shirts and dresses.', true),
            this.fabric(4, 'Silk Satin Blush', 'FAB-551209', 'https://picsum.photos/id/1084/600/600', 24000, ['Silk', 'Premium'], 'Smooth satin with soft drape.'),
            this.fabric(5, 'Adire Indigo', 'FAB-774512', 'https://picsum.photos/id/1018/600/600', 15000, ['Adire', 'Traditional'], 'Hand-dyed indigo fabric with bold motifs.'),
            this.fabric(6, 'Crepe Olive', 'FAB-620118', 'https://picsum.photos/id/1033/600/600', 13000, ['Crepe', 'Lightweight'], 'Light crepe with gentle texture.', true),
            this.fabric(7, 'Tweed Charcoal', 'FAB-902311', 'https://picsum.photos/id/1057/600/600', 22000, ['Tweed', 'Corporate'], 'Structured tweed for jackets and skirts.'),
            this.fabric(8, 'Organza Silver', 'FAB-447610', 'https://picsum.photos/id/1027/600/600', 26000, ['Organza', 'Bridal'], 'Sheer organza for layered gowns.'),
        ], 'id')

        await SewRequest.query().upsert([
            this.request(1, 'Wedding Guest Dress', 'Lace fabric with gold accents.', 'Ankara Lace', 'Navy / Gold', 'Wedding', 30000, 90000, 'open', 'Lagos', [designId(1)], fabricId(1), 'FAB-445122', 'fashioneer_source'),
            this.request(2, 'Corporate Power Suit', 'Two-piece suit with clean silhouette and soft shoulder line.', 'Tweed Charcoal', 'Charcoal', 'Corporate', 65000, 130000, 'matched', 'Abuja', [designId(15)], fabricId(7), 'FAB-902311', 'market_purchase'),
            this.request(3, 'Reception Gown Alteration', 'Adjust bodice fit and shorten hem for evening reception.', 'Lace Floral Gold', 'Ivory / Gold', 'Wedding', 25000, 60000, 'open', 'Lagos', [designId(17)], fabricId(2), 'FAB-998321', 'fashioneer_source'),
            this.request(4, 'Family Event Kaftan Set', 'Matching kaftan concept for two adults and one child.', 'Adire Indigo', 'Indigo', 'Family Event', 50000, 110000, 'open', 'Ibadan', [designId(6), designId(11)], fabricId(5), 'FAB-774512', 'customer_upload'),
            this.request(5, 'Weekend Casual Set', 'Relaxed weekend set, breathable and easy fit.', 'Crepe Olive', 'Olive', 'Casual', 28000, 75000, 'matched', 'Port Harcourt', [designId(14)], fabricId(6), 'FAB-620118', 'market_purchase'),
        ], 'id')

        await Bid.query().upsert([
            {
                id: bidId(1),
                requestId: requestId(1),
                fashioneerId: profileIds.esther,
                fashioneerName: 'Esther Adebayo',
                amount: 85000,
                durationDays: 14,
                message: 'Can deliver with two fittings included.',
                viewedBySewee: false,
            },
            {
                id: bidId(2),
                requestId: requestId(1),
                fashioneerId: profileIds.kelechi,
                fashioneerName: 'Kelechi Anozie',
                amount: 78000,
                durationDays: 18,
                message: 'Includes fabric sourcing from market.',
                viewedBySewee: true,
            },
            this.bid(3, 2, profileIds.ify, 'Ify Okoro', 118000, 24, 'Structured workwear finish with fittings.'),
            this.bid(4, 5, profileIds.kelechi, 'Kelechi Anozie', 68000, 14, 'Clean casual finish with market fabric pickup.'),
            this.bid(5, 3, profileIds.zainab, 'Zainab Yusuf', 55000, 24, 'Bridal lace adjustments with one fitting.'),
            this.bid(6, 2, profileIds.esther, 'Esther Adebayo', 125000, 17, 'Office capsule set with premium finishing.'),
            this.bid(7, 5, profileIds.ify, 'Ify Okoro', 72000, 15, 'Modern co-ord with relaxed streetwear cut.'),
            this.bid(8, 4, profileIds.zainab, 'Zainab Yusuf', 105000, 18, 'Family set with coordinated traditional details.'),
        ], 'id')

        await Job.query().upsert([
            this.job(1, 'Custom Ankara Dress', 'in_progress', '2026-01-10', '2026-02-05', '2026-02-10', 65, 'Esther Adebayo', 20, '2026-02-05', bidId(1), profileIds.esther, [{ id: 'prog-001', jobId: jobId(1), preset: 'Fabric sourced', createdAt: '2026-01-12' }, { id: 'prog-002', jobId: jobId(1), preset: 'Stitching in progress', createdAt: '2026-01-20' }]),
            this.job(2, 'Reception Lace Gown', 'ready_for_fitting', '2026-01-14', '2026-02-08', '2026-02-12', 82, 'Zainab Yusuf', 18, '2026-02-08', bidId(2), profileIds.zainab),
            this.job(3, 'Corporate Two-Piece Set', 'in_progress', '2026-01-20', '2026-02-16', '2026-02-19', 48, 'Ify Okoro', 24, '2026-02-16', bidId(3), profileIds.ify),
            this.job(4, 'Weekend Kaftan Alteration', 'pending', '2026-01-28', '2026-02-18', '2026-02-22', 15, 'Kelechi Anozie', 14, '2026-02-18', bidId(4), profileIds.kelechi),
            this.job(5, 'Bridal Reception Gown', 'completed', '2025-11-03', '2025-11-27', '2025-11-30', 100, 'Zainab Yusuf', 24, '2025-11-27', bidId(5), profileIds.zainab, [{ id: 'prog-005', jobId: jobId(5), preset: 'Delivered and completed', createdAt: '2025-11-27' }]),
            this.job(6, 'Office Capsule Set', 'completed', '2025-12-01', '2025-12-18', '2025-12-21', 100, 'Esther Adebayo', 17, '2025-12-18', bidId(6), profileIds.esther, [{ id: 'prog-006', jobId: jobId(6), preset: 'Delivered and completed', createdAt: '2025-12-18' }]),
            this.job(7, 'Streetwear Co-ord', 'completed', '2025-12-05', '2025-12-20', '2025-12-23', 100, 'Ify Okoro', 15, '2025-12-20', bidId(7), profileIds.ify, [{ id: 'prog-007', jobId: jobId(7), preset: 'Delivered and completed', createdAt: '2025-12-20' }]),
            this.job(8, 'Traditional Family Set', 'completed', '2025-12-10', '2025-12-28', '2025-12-31', 100, 'Zainab Yusuf', 18, '2025-12-28', bidId(8), profileIds.zainab, [{ id: 'prog-008', jobId: jobId(8), preset: 'Delivered and completed', createdAt: '2025-12-28' }]),
        ], 'id')

        await Measurement.query().upsert([
            {
                id: measurementId(1),
                userId: userIds.amina,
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
            },
        ], 'id')

        await UserNotification.query().upsert([
            {
                id: notificationId(1),
                userId: userIds.esther,
                type: 'BID_VIEWED',
                title: 'Bid viewed',
                description: 'Your bid on Wedding Guest Dress was viewed.',
                meta: json({ bidId: bidId(2), requestId: requestId(1) }),
            },
            {
                id: notificationId(2),
                userId: userIds.amina,
                type: 'JOB_UPDATE',
                title: 'Progress update',
                description: 'Fabric has been sourced for Custom Ankara Dress.',
                meta: json({ jobId: jobId(1) }),
            },
        ], 'id')

        await Activity.query().upsert([
            {
                id: activityId(1),
                userId: userIds.amina,
                type: 'REQUEST_CREATED',
                title: 'Request created',
                description: 'Wedding Guest Dress',
                icon: 'assignment',
                meta: json({ requestId: requestId(1) }),
            },
            {
                id: activityId(2),
                userId: userIds.amina,
                type: 'BID_RECEIVED',
                title: 'New bid received',
                description: 'Esther Adebayo placed a bid',
                icon: 'local_offer',
                meta: json({ bidId: bidId(1), requestId: requestId(1) }),
            },
            {
                id: activityId(3),
                userId: userIds.amina,
                type: 'JOB_PROGRESS_UPDATED',
                title: 'Progress update',
                description: 'Fabric sourced for Custom Ankara Dress',
                icon: 'timeline',
                meta: json({ jobId: jobId(1) }),
            },
        ], 'id')
    }

    private design (
        index: number,
        title: string,
        price: number,
        rating: number,
        sewedCount: number,
        audience: string,
        designerName: string,
        location: string,
        category: string,
        sizes: string[],
        imageUrl: string,
        imageRatio: number,
        tag: string,
        description: string,
        images: string[],
    ) {
        return {
            id: designId(index),
            userId: ownerIdForFashioneer(designerName),
            title,
            price,
            rating,
            sewedCount,
            audience,
            designerName,
            location,
            category,
            sizes: json(sizes),
            imageUrl,
            imageRatio,
            tag,
            description,
            images: json(images),
        }
    }

    private fabric (
        index: number,
        name: string,
        tag: string,
        imageUrl: string,
        pricePerUnit: number,
        tags: string[],
        description: string,
        isBookmarked = false,
    ) {
        return {
            id: fabricId(index),
            userId: userIds.amina,
            name,
            tag,
            imageUrl,
            pricePerUnit,
            tags: json(tags),
            description,
            isBookmarked,
        }
    }

    private request (
        index: number,
        title: string,
        notes: string,
        fabric: string,
        color: string,
        occasion: string,
        budgetMin: number,
        budgetMax: number,
        status: string,
        location: string,
        attachedDesignIds: string[],
        attachedFabricId: string,
        attachedFabricTag: string,
        fabricIntent: string,
    ) {
        return {
            id: requestId(index),
            userId: userIds.amina,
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
            attachedFabricId,
            attachedFabricTag,
            fabricIntent,
        }
    }

    private bid (
        index: number,
        requestIndex: number,
        fashioneerId: string,
        fashioneerName: string,
        amount: number,
        durationDays: number,
        message: string,
    ) {
        return {
            id: bidId(index),
            requestId: requestId(requestIndex),
            fashioneerId,
            fashioneerName,
            amount,
            durationDays,
            message,
            viewedBySewee: false,
        }
    }

    private job (
        index: number,
        title: string,
        status: string,
        startDate: string,
        dueDate: string,
        hardStopDate: string,
        progress: number,
        fashioneerName: string,
        durationDays: number,
        endDate: string,
        selectedBidId: string,
        fashioneerId: string,
        progressUpdates: Record<string, unknown>[] = [],
    ) {
        return {
            id: jobId(index),
            title,
            status,
            startDate,
            dueDate,
            hardStopDate,
            progress,
            customerName: 'Amina Okoye',
            fashioneerName,
            durationDays,
            endDate,
            selectedBidId,
            seweeId: profileIds.amina,
            fashioneerId,
            progressUpdates: json(progressUpdates),
        }
    }
}
