export type UserRole = 'customer' | 'fashioneer'
export type JobStatus = 'pending' | 'in_progress' | 'ready_for_fitting' | 'completed'
export type SewRequestStatus = 'open' | 'matched' | 'closed'

export interface UserProfile {
    id: string
    name: string
    location: string
    email?: string
    avatarUrl?: string
    rating?: number
}

export interface CustomerProfile extends UserProfile {
    measurementCode?: string
    gender?: string
    birthday?: string
    countryRegion?: string
}

export interface FashioneerProfile extends UserProfile {
    specialties?: string[]
    serviceInfo?: string
    verified?: boolean
}

export interface DesignItem {
    id: string
    title: string
    price: number
    imageUrl?: string
    imageRatio?: string | number
    rating?: number
    sewedCount?: number
    audience?: 'men' | 'women' | 'kids' | 'unisex'
    location?: string
    category?: string
    sizes?: string[]
    tag?: string
    description?: string
    images?: string[]
    isBookmarked?: boolean
    designerName?: string
}

export interface FabricItem {
    id: string
    name: string
    tag: string
    imageUrl?: string
    pricePerUnit?: number
    tags?: string[]
    description?: string
    isBookmarked?: boolean
}

export interface SewRequest {
    id: string
    title: string
    notes?: string
    images?: string[]
    attachedDesignIds?: string[]
    attachedFabricId?: string
    attachedFabricTag?: string
    attachedFabricImage?: string
    fabricIntent?: 'market_purchase' | 'fashioneer_source' | 'customer_upload' | 'none'
    fabric?: string
    color?: string
    occasion?: string
    budgetMin?: number
    budgetMax?: number
    status: SewRequestStatus
    createdAt: string
    location?: string
}

export interface ProgressUpdate {
    id: string
    jobId: string
    preset: string
    note?: string
    photos?: string[]
    createdAt: string
}

export interface Job {
    id: string
    title: string
    status: JobStatus
    startDate?: string
    dueDate?: string
    hardStopDate?: string
    progress?: number
    customerName?: string
    fashioneerName?: string
    selectedBidId?: string
    seweeId?: string
    fashioneerId?: string
    durationDays?: number
    endDate?: string
    progressUpdates?: ProgressUpdate[]
}

export interface MeasurementRecord {
    id: string
    label: string
    values: Record<string, string | number>
    updatedAt: string
    code?: string
    photoUrl?: string
}

export interface MeasurementCodeLookup {
    code: string
    values: Record<string, string | number>
    photoUrl?: string
}

export interface Bid {
    id: string
    requestId: string
    fashioneerId: string
    fashioneerName: string
    amount: number
    durationDays: number
    message?: string
    createdAt: string
    viewedBySewee?: boolean
}

export type NotificationType =
    | 'BID_VIEWED'
    | 'BID_ACCEPTED'
    | 'JOB_STATUS_UPDATED'
    | 'EXTENSION_REQUESTED'

export interface NotificationItem {
    id: string
    type: NotificationType
    title: string
    message: string
    createdAt: string
    read?: boolean
    meta?: Record<string, string>
}

interface StoredUser {
    id: string
    email: string
    password: string
    role: UserRole
    name: string
}

const today = () => new Date().toISOString().slice(0, 10)
const tokenFor = (user: StoredUser) => `itta-token-${user.id}`

const users: StoredUser[] = [
    {
        id: 'cust-001',
        email: 'customer@itta.test',
        password: 'password',
        role: 'customer',
        name: 'Amina Okoye',
    },
    {
        id: 'fash-101',
        email: 'fashioneer@itta.test',
        password: 'password',
        role: 'fashioneer',
        name: 'Esther Adebayo',
    },
]

const customerProfile: CustomerProfile = {
    id: 'cust-001',
    name: 'Amina Okoye',
    location: 'Lagos, Nigeria',
    email: 'customer@itta.test',
    rating: 4.8,
    measurementCode: 'ITT-7F2A',
    gender: 'Female',
    birthday: '1994-04-18',
    countryRegion: 'Nigeria',
}

const fashioneerProfile: FashioneerProfile = {
    id: 'fash-101',
    name: 'Esther Adebayo',
    location: 'Lagos, Nigeria',
    email: 'fashioneer@itta.test',
    rating: 4.9,
    verified: true,
    specialties: ['Ankara', 'Bridal', 'Formal wear'],
    serviceInfo: 'Custom tailoring and ready-made outfits with tracked progress.',
}

const designs: DesignItem[] = [
    {
        id: 'des-001',
        title: 'Ankara Suit Jacket',
        price: 45000,
        rating: 4.7,
        sewedCount: 128,
        audience: 'men',
        designerName: 'Esther Adebayo',
        location: 'Lagos',
        category: 'Traditional',
        sizes: ['S', 'M', 'L'],
        imageUrl: 'https://picsum.photos/id/1011/600/720',
        imageRatio: 0.83,
        tag: 'DES-114233',
        description: 'Structured Ankara jacket with modern lapel.',
        images: ['https://picsum.photos/id/1011/600/720', 'https://picsum.photos/id/1012/600/800'],
    },
    {
        id: 'des-002',
        title: 'Casual Kaftan',
        price: 38000,
        rating: 4.6,
        sewedCount: 95,
        audience: 'men',
        designerName: 'Kelechi Anozie',
        location: 'Ibadan',
        category: 'Casual',
        sizes: ['M', 'L', 'XL'],
        imageUrl: 'https://picsum.photos/id/1025/600/860',
        imageRatio: 0.7,
        tag: 'DES-882901',
        description: 'Relaxed kaftan with bold print.',
        images: ['https://picsum.photos/id/1025/600/860'],
    },
    {
        id: 'des-003',
        title: 'Minimal Linen Set',
        price: 52000,
        rating: 4.8,
        sewedCount: 64,
        audience: 'women',
        designerName: 'Zainab Yusuf',
        location: 'Abuja',
        category: 'Formal',
        sizes: ['S', 'M'],
        imageUrl: 'https://picsum.photos/id/1005/600/780',
        imageRatio: 0.77,
        tag: 'DES-553781',
        description: 'Clean linen set with structured finish.',
        images: ['https://picsum.photos/id/1005/600/780'],
    },
    {
        id: 'des-004',
        title: 'Streetwear Co-ord',
        price: 41000,
        rating: 4.5,
        sewedCount: 142,
        audience: 'unisex',
        designerName: 'Ify Okoro',
        location: 'Lagos',
        category: 'Street',
        sizes: ['M', 'L', 'XL'],
        imageUrl: 'https://picsum.photos/id/1047/600/900',
        imageRatio: 0.67,
        tag: 'DES-671204',
        description: 'Relaxed streetwear co-ord with tapered fit.',
        images: ['https://picsum.photos/id/1047/600/900'],
    },
    {
        id: 'des-005',
        title: 'Kids Ankara Set',
        price: 18000,
        rating: 4.6,
        sewedCount: 41,
        audience: 'kids',
        designerName: 'Adekunle Bello',
        location: 'Lagos',
        category: 'Traditional',
        sizes: ['XS', 'S'],
        imageUrl: 'https://picsum.photos/id/1069/600/780',
        imageRatio: 0.77,
        tag: 'DES-220511',
        description: 'Two-piece Ankara set tailored for kids.',
        images: ['https://picsum.photos/id/1069/600/780'],
    },
]

const fabrics: FabricItem[] = [
    {
        id: 'fab-001',
        name: 'Blue Ankara Cotton',
        tag: 'FAB-220011',
        imageUrl: 'https://picsum.photos/id/1060/600/600',
        pricePerUnit: 4500,
        tags: ['ankara', 'cotton'],
        description: 'Vibrant Ankara cotton for jackets and sets.',
    },
    {
        id: 'fab-002',
        name: 'Ivory Lace',
        tag: 'FAB-889011',
        imageUrl: 'https://picsum.photos/id/1056/600/600',
        pricePerUnit: 9000,
        tags: ['lace', 'bridal'],
        description: 'Soft ivory lace suited for occasion wear.',
    },
    {
        id: 'fab-003',
        name: 'Forest Linen',
        tag: 'FAB-441552',
        imageUrl: 'https://picsum.photos/id/1059/600/600',
        pricePerUnit: 6500,
        tags: ['linen', 'plain'],
        description: 'Breathable linen with a structured drape.',
    },
]

const sewRequests: SewRequest[] = [
    {
        id: 'req-001',
        title: 'Wedding guest kaftan',
        notes: 'Clean embroidery, breathable fabric, delivery before next month.',
        images: ['https://picsum.photos/id/1035/600/700'],
        attachedDesignIds: ['des-002'],
        attachedFabricId: 'fab-001',
        attachedFabricTag: 'FAB-220011',
        attachedFabricImage: 'https://picsum.photos/id/1060/600/600',
        fabricIntent: 'market_purchase',
        color: 'Blue',
        occasion: 'Wedding',
        budgetMin: 35000,
        budgetMax: 60000,
        status: 'open',
        createdAt: '2026-05-01',
        location: 'Lagos',
    },
    {
        id: 'req-002',
        title: 'Office-ready linen set',
        notes: 'Minimal, sharp, and comfortable for weekdays.',
        images: ['https://picsum.photos/id/1038/600/700'],
        attachedDesignIds: ['des-003'],
        fabricIntent: 'fashioneer_source',
        color: 'Green',
        occasion: 'Work',
        budgetMin: 50000,
        budgetMax: 75000,
        status: 'matched',
        createdAt: '2026-05-03',
        location: 'Abuja',
    },
]

const jobs: Job[] = [
    {
        id: 'job-001',
        title: 'Wedding guest kaftan',
        status: 'in_progress',
        startDate: '2026-05-02',
        dueDate: '2026-05-23',
        hardStopDate: '2026-05-30',
        progress: 55,
        customerName: 'Amina Okoye',
        fashioneerName: 'Esther Adebayo',
        selectedBidId: 'bid-001',
        seweeId: 'cust-001',
        fashioneerId: 'fash-101',
        durationDays: 21,
        progressUpdates: [
            {
                id: 'prog-001',
                jobId: 'job-001',
                preset: 'Fabric has been sourced',
                note: 'Ankara cotton confirmed.',
                photos: ['https://picsum.photos/id/1060/600/600'],
                createdAt: '2026-05-04',
            },
        ],
    },
]

const measurements: MeasurementRecord[] = [
    {
        id: 'meas-001',
        label: 'Amina default',
        code: 'ITT-7F2A',
        updatedAt: '2026-05-02',
        values: {
            chest: 36,
            waist: 30,
            hip: 40,
            shoulder: 15,
            length: 42,
        },
        photoUrl: 'https://picsum.photos/id/1012/600/700',
    },
]

const bids: Bid[] = [
    {
        id: 'bid-001',
        requestId: 'req-001',
        fashioneerId: 'fash-101',
        fashioneerName: 'Esther Adebayo',
        amount: 52000,
        durationDays: 21,
        message: 'I can source the fabric and share progress updates.',
        createdAt: '2026-05-01',
        viewedBySewee: false,
    },
]

const notifications: NotificationItem[] = [
    {
        id: 'not-001',
        type: 'BID_VIEWED',
        title: 'Bid viewed',
        message: 'A customer viewed your bid for Wedding guest kaftan.',
        createdAt: '2026-05-02',
        read: false,
        meta: { requestId: 'req-001' },
    },
]

function clone<T> (value: T): T {
    return structuredClone(value)
}

function findUserByToken (token?: string) {
    const raw = token?.replace(/^Bearer\s+/i, '')
    
return users.find((user) => tokenFor(user) === raw) ?? null
}

export const ittaDataStore = {
    login (email: string, password: string, role?: UserRole) {
        const normalizedEmail = email.toLowerCase()
        let user = users.find((item) => item.email === normalizedEmail && item.password === password)

        if (!user && role) {
            user = {
                id: `${role.slice(0, 4)}-${Date.now()}`,
                email: normalizedEmail,
                password,
                role,
                name: normalizedEmail.split('@')[0] || 'Itta User',
            }
            users.push(user)
        }

        if (!user) return null

        return {
            token: tokenFor(user),
            role: user.role,
            user: this.profileForUser(user),
        }
    },

    register (email: string, password: string, role: UserRole, name?: string) {
        const normalizedEmail = email.toLowerCase()
        let user = users.find((item) => item.email === normalizedEmail)

        if (!user) {
            user = {
                id: `${role.slice(0, 4)}-${Date.now()}`,
                email: normalizedEmail,
                password,
                role,
                name: name?.trim() || 'Itta User',
            }
            users.push(user)
        }

        return {
            token: tokenFor(user),
            role: user.role,
            user: this.profileForUser(user),
        }
    },

    me (authorization?: string) {
        const user = findUserByToken(authorization)
        
return user ? { role: user.role, user: this.profileForUser(user) } : null
    },

    profileForUser (user: StoredUser): UserProfile {
        if (user.role === 'fashioneer') {
            return { ...fashioneerProfile, id: user.id, email: user.email, name: user.name }
        }

        return { ...customerProfile, id: user.id, email: user.email, name: user.name }
    },

    customerProfile () {
        return clone(customerProfile)
    },

    updateCustomerProfile (payload: Partial<CustomerProfile>) {
        Object.assign(customerProfile, payload)
        
return clone(customerProfile)
    },

    fashioneerProfile () {
        return clone(fashioneerProfile)
    },

    updateFashioneerProfile (payload: Partial<FashioneerProfile>) {
        Object.assign(fashioneerProfile, payload)
        
return clone(fashioneerProfile)
    },

    searchDesigns (query: Partial<DesignItem> & { priceMin?: number, priceMax?: number, rating?: number, size?: string }) {
        let result = designs

        if (query.category) {
            const category = query.category.toLowerCase()
            result = result.filter((design) => design.category?.toLowerCase() === category || design.audience === category)
        }
        if (query.size) result = result.filter((design) => design.sizes?.includes(query.size as string))
        if (query.location) result = result.filter((design) => design.location?.toLowerCase().includes(query.location!.toLowerCase()))
        if (query.priceMin) result = result.filter((design) => design.price >= Number(query.priceMin))
        if (query.priceMax) result = result.filter((design) => design.price <= Number(query.priceMax))
        if (query.rating) result = result.filter((design) => (design.rating ?? 0) >= Number(query.rating))

        return clone(result)
    },

    design (id: string) {
        return clone(designs.find((design) => design.id === id) ?? null)
    },

    designByTag (tag: string) {
        return clone(designs.find((design) => design.tag === tag) ?? null)
    },

    createDesign (payload: DesignItem) {
        const design = { ...payload, id: payload.id || `des-${Date.now()}` }
        designs.unshift(design)
        
return clone(design)
    },

    bookmarkDesign (id: string) {
        const design = designs.find((item) => item.id === id)
        if (!design) return null
        design.isBookmarked = !design.isBookmarked
        
return clone(design)
    },

    fabrics () {
        return clone(fabrics)
    },

    fabric (id: string) {
        return clone(fabrics.find((fabric) => fabric.id === id) ?? null)
    },

    fabricByTag (tag: string) {
        return clone(fabrics.find((fabric) => fabric.tag === tag) ?? null)
    },

    requests () {
        return clone(sewRequests)
    },

    request (id: string) {
        return clone(sewRequests.find((request) => request.id === id) ?? null)
    },

    createRequest (payload: SewRequest) {
        const request = { ...payload, id: payload.id || `req-${Date.now()}`, createdAt: payload.createdAt || today() }
        sewRequests.unshift(request)
        
return clone(request)
    },

    bidsForRequest (requestId: string) {
        return clone(bids.filter((bid) => bid.requestId === requestId))
    },

    createBid (payload: Bid) {
        const bid = { ...payload, id: payload.id || `bid-${Date.now()}`, createdAt: payload.createdAt || today() }
        bids.unshift(bid)
        notifications.unshift({
            id: `not-${Date.now()}`,
            type: 'BID_VIEWED',
            title: 'New bid submitted',
            message: `${bid.fashioneerName} submitted a bid.`,
            createdAt: new Date().toISOString(),
            read: false,
            meta: { requestId: bid.requestId },
        })
        
return clone(bid)
    },

    markBidViewed (bidId: string) {
        const bid = bids.find((item) => item.id === bidId)
        if (!bid) return null
        bid.viewedBySewee = true
        
return clone(bid)
    },

    jobs () {
        return clone(jobs)
    },

    createJob (payload: Job) {
        const job = { ...payload, id: payload.id || `job-${Date.now()}` }
        jobs.unshift(job)
        
return clone(job)
    },

    updateJobStatus (id: string, status: JobStatus) {
        const job = jobs.find((item) => item.id === id)
        if (!job) return null
        job.status = status
        
return clone(job)
    },

    requestExtension (id: string, newDate: string) {
        const job = jobs.find((item) => item.id === id)
        if (!job) return null
        job.dueDate = newDate
        notifications.unshift({
            id: `not-${Date.now()}`,
            type: 'EXTENSION_REQUESTED',
            title: 'Extension requested',
            message: `New delivery date requested for ${job.title}.`,
            createdAt: new Date().toISOString(),
            read: false,
            meta: { jobId: id },
        })
        
return clone(job)
    },

    addProgressUpdate (jobId: string, update: ProgressUpdate) {
        const job = jobs.find((item) => item.id === jobId)
        if (!job) return null
        job.progressUpdates ??= []
        job.progressUpdates.unshift(update)
        if (update.preset === 'Delivered and completed') {
            job.status = 'completed'
            job.progress = 100
        }
        
return clone(job)
    },

    measurements () {
        return clone(measurements)
    },

    updateMeasurement (id: string, payload: MeasurementRecord) {
        const index = measurements.findIndex((item) => item.id === id)
        const record = { ...payload, id, updatedAt: payload.updatedAt || today() }

        if (index >= 0) measurements[index] = record
        else measurements.push(record)

        return clone(record)
    },

    lookupMeasurementCode (code: string) {
        const found = measurements.find((item) => item.code === code)
        if (!found) return null
        
return clone({ code, values: found.values, photoUrl: found.photoUrl })
    },

    notifications () {
        return clone(notifications)
    },

    markNotificationRead (id: string) {
        const notification = notifications.find((item) => item.id === id)
        if (!notification) return null
        notification.read = true
        
return clone(notification)
    },
}
