import { Seeder } from '@arkstack/database'
import { IttaDemoDiscoverySeeder } from './IttaDemoDiscoverySeeder'
import { IttaDemoEngagementSeeder } from './IttaDemoEngagementSeeder'
import { IttaDemoIdentitySeeder } from './IttaDemoIdentitySeeder'
import { IttaDemoInboxSeeder } from './IttaDemoInboxSeeder'
import { IttaDemoWorkSeeder } from './IttaDemoWorkSeeder'
import { PlanSeeder } from './PlanSeeder'

export class IttaDemoSeeder extends Seeder {
    public async run (): Promise<void> {
        await this.call(
            IttaDemoIdentitySeeder,
            IttaDemoDiscoverySeeder,
            IttaDemoWorkSeeder,
            IttaDemoEngagementSeeder,
            IttaDemoInboxSeeder,
            PlanSeeder,
        )
    }
}
