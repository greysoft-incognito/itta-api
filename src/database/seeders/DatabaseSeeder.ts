import { ContentSeeder } from './ContentSeeder'
import { IttaDemoSeeder } from './IttaDemoSeeder'
import { Seeder } from '@arkstack/database'
import { UserSeeder } from './UserSeeder'

export class DatabaseSeeder extends Seeder {
    public async run (): Promise<void> {
        await this.call(
            UserSeeder,
            IttaDemoSeeder,
            ContentSeeder,
        )
    }
}
