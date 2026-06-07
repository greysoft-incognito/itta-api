import { Seeder } from '@arkstack/database'
import { IttaDemoSeeder } from './IttaDemoSeeder'

export class DatabaseSeeder extends Seeder {
    public async run (): Promise<void> {
        await this.call(
            IttaDemoSeeder,
        )
    }
}
