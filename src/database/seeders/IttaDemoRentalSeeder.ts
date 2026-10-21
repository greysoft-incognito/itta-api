import { fakerEN_NG } from '@faker-js/faker'
import { pictwoImage } from '@pictwo/faker'

import { Rental } from 'src/app/models/Rental'
import { RentalCategory, RentalItem } from 'src/app/models/RentalItem'
import { Seeder } from '@arkstack/database'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { User } from 'src/app/models/User'
import { rentalFashionId, snapshotOf } from 'src/app/support/rentals'

const faker = { ...fakerEN_NG, image: pictwoImage() }

interface ItemSeed {
  name: string
  description: string
  category: RentalCategory
  swatch: string
  pricePerDay: number
  deposit: number
  minDays: number
  maxDays: number
}

// A spread across every category so the browse grid + chips render meaningfully.
const ITEMS: ItemSeed[] = [
  {
    name: 'Pearl Royal Tiara',
    description:
      'Handcrafted silver tiara with freshwater pearls. A statement crown for traditional and white wedding ceremonies. Comes in a velvet carrying case.',
    category: 'accessory',
    swatch: 'linear-gradient(135deg, #f8f0e3, #d9c08e)',
    pricePerDay: 8_500,
    deposit: 45_000,
    minDays: 1,
    maxDays: 7,
  },
  {
    name: 'Cathedral-Length Lace Veil',
    description:
      '12ft French lace veil with scalloped trim and pearl detailing. Steamed and inspected after every rental.',
    category: 'accessory',
    swatch: 'linear-gradient(135deg, #fff8f0, #e9d3b0)',
    pricePerDay: 6_000,
    deposit: 35_000,
    minDays: 1,
    maxDays: 5,
  },
  {
    name: 'Crystal Drop Earring & Necklace Set',
    description:
      'Cubic zirconia and crystal three-piece set (necklace + drop earrings + bracelet), coordinated for traditional engagement & reception.',
    category: 'jewelry',
    swatch: 'linear-gradient(135deg, #f0f4ff, #b8c8e6)',
    pricePerDay: 12_000,
    deposit: 80_000,
    minDays: 1,
    maxDays: 4,
  },
  {
    name: 'Italian Ivory Heels',
    description:
      'Premium leather block-heel sandals in ivory satin, sizes 38–42. Reinforced sole; comfortable for an 8-hour event.',
    category: 'shoes',
    swatch: 'linear-gradient(135deg, #fdf6ea, #d8c294)',
    pricePerDay: 5_500,
    deposit: 30_000,
    minDays: 1,
    maxDays: 5,
  },
  {
    name: 'Cinderella Ballgown',
    description:
      'Ivory tulle ballgown with crystal-detail bodice. Dry-cleaned and freshened after every return.',
    category: 'dress',
    swatch: 'linear-gradient(135deg, #fffaf3, #d8c294)',
    pricePerDay: 35_000,
    deposit: 250_000,
    minDays: 1,
    maxDays: 4,
  },
  {
    name: 'Beaded Ivory Clutch',
    description:
      'Hand-beaded ivory clutch with detachable chain strap. Holds the essentials. Pristine condition.',
    category: 'bag',
    swatch: 'linear-gradient(135deg, #fdf2d8, #cea66a)',
    pricePerDay: 3_500,
    deposit: 18_000,
    minDays: 1,
    maxDays: 7,
  },
  {
    name: 'Gold-Plated Bangle Stack',
    description:
      'Set of 12 mixed-finish gold bangles for traditional weddings. Hypoallergenic plating.',
    category: 'jewelry',
    swatch: 'linear-gradient(135deg, #f8e1a8, #8a6914)',
    pricePerDay: 7_500,
    deposit: 40_000,
    minDays: 1,
    maxDays: 5,
  },
  {
    name: 'Floral Crown',
    description:
      'Silk-flower headpiece in blush and ivory, plus matching bouquet hairpin. Light enough for all-day wear.',
    category: 'accessory',
    swatch: 'linear-gradient(135deg, #ffe9e3, #d68a8a)',
    pricePerDay: 4_500,
    deposit: 22_000,
    minDays: 1,
    maxDays: 6,
  },
  {
    name: 'Midnight Navy 3-Piece Suit',
    description:
      'Italian wool 3-piece suit (jacket + waistcoat + trousers), sizes 38R–46R. Comes pressed and lint-rolled.',
    category: 'suit',
    swatch: 'linear-gradient(135deg, #1a2540, #0d1426)',
    pricePerDay: 18_000,
    deposit: 120_000,
    minDays: 1,
    maxDays: 4,
  },
  {
    name: 'Embroidered White Agbada Set',
    description:
      'Cream agbada with gold-thread embroidery — flowing robe + matching kaftan + trousers + cap. Perfect for owambe.',
    category: 'suit',
    swatch: 'linear-gradient(135deg, #f6efd9, #d4af37)',
    pricePerDay: 25_000,
    deposit: 180_000,
    minDays: 1,
    maxDays: 3,
  },
  {
    name: 'Burgundy Velvet Blazer',
    description:
      'Single-breasted velvet dinner jacket with satin lapels. Cut for slim sizes 38R–44R.',
    category: 'suit',
    swatch: 'linear-gradient(135deg, #4a1020, #7a2030)',
    pricePerDay: 9_500,
    deposit: 55_000,
    minDays: 1,
    maxDays: 4,
  },
  {
    name: 'Aso-Oke Bridal Set',
    description:
      'Hand-loomed aso-oke iro & buba with matching gele and ipele. Royal indigo & gold weave. Includes wrap-tying assistance.',
    category: 'traditional',
    swatch: 'linear-gradient(135deg, #1a2a5a, #d4af37)',
    pricePerDay: 22_000,
    deposit: 150_000,
    minDays: 1,
    maxDays: 3,
  },
  {
    name: 'Royal Kaftan & Cap',
    description:
      'Long-sleeve embroidered kaftan in deep emerald with matching kufi cap. Free-size cut. Great for nikkah.',
    category: 'traditional',
    swatch: 'linear-gradient(135deg, #1a5a3a, #2a8a5a)',
    pricePerDay: 12_000,
    deposit: 60_000,
    minDays: 1,
    maxDays: 4,
  },
  {
    name: 'Designer Top-Handle Tote',
    description:
      'Saffiano leather structured tote, deep tan with gold hardware. Statement piece for events and shoots.',
    category: 'bag',
    swatch: 'linear-gradient(135deg, #8b5a2b, #6a3f1a)',
    pricePerDay: 6_500,
    deposit: 95_000,
    minDays: 1,
    maxDays: 5,
  },
]

function isoIn(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
}

/**
 * Seeds the rental catalog (one piece per category spread across demo sellers,
 * faker imagery) plus a few demo bookings so the seller dashboard renders with
 * data. Replaces the frontend rentals-mock. Idempotent per item name + seller.
 */
export class IttaDemoRentalSeeder extends Seeder {
  public async run(): Promise<void> {
    const sellers = (
      await SellerProfile.query()
        .orderBy([{ createdAt: 'asc' }])
        .limit(5)
        .get()
    ).all()

    if (!sellers.length) return

    const created: RentalItem[] = []

    for (let i = 0; i < ITEMS.length; i++) {
      const seed = ITEMS[i]!
      const seller = sellers[i % sellers.length]!
      const sellerId = String(seller.getAttribute('userId'))

      const existing = await RentalItem.query().where({ name: seed.name, sellerId }).first()

      if (existing) {
        created.push(existing)
        continue
      }

      const item = await new RentalItem()
        .fill({
          fashionId: rentalFashionId('RNT'),
          sellerId,
          sellerName: String(seller.getAttribute('businessName') ?? 'Bridal Vendor'),
          sellerLocation: (seller.getAttribute('location') as string) ?? 'Lagos',
          name: seed.name,
          description: seed.description,
          category: seed.category,
          swatch: seed.swatch,
          imageUrl: faker.image.africanFashion({ seed: `rental-${i}` }),
          pricePerDay: seed.pricePerDay,
          deposit: seed.deposit,
          minDays: seed.minDays,
          maxDays: seed.maxDays,
          rating: faker.number.float({ min: 4.5, max: 5, fractionDigits: 1 }),
          reviewCount: faker.number.int({ min: 8, max: 60 }),
          published: true,
        })
        .save()

      created.push(item)
    }

    await this.seedBookings(created)
  }

  /** A handful of bookings against the first item so the seller dashboard + the
   *  demo client's "My rentals" both have content. Idempotent per item. */
  private async seedBookings(items: RentalItem[]): Promise<void> {
    const client = await User.query().where({ email: 'client@itta.demo.ng' }).first()

    if (!client || !items.length) return

    const samples: {
      item: RentalItem
      offset: number
      length: number
      status: 'confirmed' | 'collected' | 'returned'
    }[] = [
      { item: items[0]!, offset: -2, length: 4, status: 'collected' },
      { item: items[0]!, offset: 6, length: 2, status: 'confirmed' },
      { item: items[2]!, offset: -12, length: 2, status: 'returned' },
    ]

    for (const s of samples) {
      const startDate = isoIn(s.offset)
      const existing = await Rental.query()
        .where({ itemId: s.item.id, clientId: client.id, startDate })
        .first()

      if (existing) continue

      const endDate = isoIn(s.offset + s.length - 1)
      const fee = Number(s.item.pricePerDay ?? 0) * s.length
      const deposit = Number(s.item.deposit ?? 0)

      await new Rental()
        .fill({
          fashionId: rentalFashionId('RBK'),
          itemId: s.item.id,
          clientId: client.id,
          sellerId: s.item.sellerId,
          itemSnapshot: snapshotOf(s.item),
          startDate,
          endDate,
          rentalFee: fee,
          deposit,
          total: fee + deposit,
          currency: 'NGN',
          status: s.status,
          collectedAt:
            s.status !== 'confirmed'
              ? new Date(Date.now() + s.offset * 86_400_000).toISOString()
              : null,
          returnedAt:
            s.status === 'returned'
              ? new Date(Date.now() + (s.offset + s.length) * 86_400_000).toISOString()
              : null,
        })
        .save()
    }
  }
}
