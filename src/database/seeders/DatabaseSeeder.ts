import { Seeder } from '@arkstack/database'
import { IttaDemoSeeder } from './IttaDemoSeeder'
import { UserSeeder } from './UserSeeder'

export class DatabaseSeeder extends Seeder {
    public async run (): Promise<void> {
        await this.call(
            UserSeeder,
            IttaDemoSeeder,
        )
    }
}
