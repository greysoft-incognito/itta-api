import { Seeder } from '@arkstack/database'
import { IttaDemoCollectionSeeder } from './IttaDemoCollectionSeeder'
import { IttaDemoCommerceSeeder } from './IttaDemoCommerceSeeder'
import { IttaDemoDiscoverySeeder } from './IttaDemoDiscoverySeeder'
import { IttaDemoEngagementSeeder } from './IttaDemoEngagementSeeder'
import { IttaDemoIdentitySeeder } from './IttaDemoIdentitySeeder'
import { IttaDemoInboxSeeder } from './IttaDemoInboxSeeder'
import { IttaDemoRentalSeeder } from './IttaDemoRentalSeeder'
import { IttaDemoWorkSeeder } from './IttaDemoWorkSeeder'
import { PlanSeeder } from './PlanSeeder'

export class IttaDemoSeeder extends Seeder {
    public async run (): Promise<void> {
        await this.call(
            IttaDemoIdentitySeeder,
            IttaDemoDiscoverySeeder,
            // Marketplace orders need the sellers' listings from discovery.
            IttaDemoCommerceSeeder,
            IttaDemoWorkSeeder,
            IttaDemoEngagementSeeder,
            IttaDemoInboxSeeder,
            // Curated collections reference seeded designs, so run after discovery.
            IttaDemoCollectionSeeder,
            // Rentals are owned by seeded sellers, so run after identity.
            IttaDemoRentalSeeder,
            PlanSeeder,
        )
    }
}
