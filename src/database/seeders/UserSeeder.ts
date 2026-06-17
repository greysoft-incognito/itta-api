// import { Hash } from '@arkstack/common'
import { Seeder } from '@arkstack/database'
import { User } from 'src/app/models/User'

export class UserSeeder extends Seeder {
    public async run (): Promise<void> {
        await User.factory().count(15).createMany()
    }
}
