// import { Hash } from '@arkstack/common'
import { Seeder } from '@arkstack/database'
import { User } from 'src/app/models/User'

export class UserSeeder extends Seeder {
    public async run (): Promise<void> {
        await User.factory().count(15).createMany()
        // await User.query().upsert([
        //     {
        //         id: '00000000-0000-4000-8001-000000000001',
        //         firstName: 'Amina',
        //         lastName: 'Okoye',
        //         email: 'amina@example.com',
        //         role: 'client',
        //         password: await Hash.make('password'),
        //     },
        //     {
        //         id: '00000000-0000-4000-8001-000000000002',
        //         firstName: 'Esther',
        //         lastName: 'Adebayo',
        //         email: 'esther@example.com',
        //         role: 'creator',
        //         password: await Hash.make('password'),
        //     },
        //     {
        //         id: '00000000-0000-4000-8001-000000000003',
        //         firstName: 'Zainab',
        //         lastName: 'Yusuf',
        //         email: 'zainab@example.com',
        //         role: 'creator',
        //         password: await Hash.make('password'),
        //     },
        //     {
        //         id: '00000000-0000-4000-8001-000000000004',
        //         firstName: 'Kelechi',
        //         lastName: 'Anozie',
        //         email: 'kelechi@example.com',
        //         role: 'creator',
        //         password: await Hash.make('password'),
        //     },
        //     {
        //         id: '00000000-0000-4000-8001-000000000005',
        //         firstName: 'Adekunle',
        //         lastName: 'Bello',
        //         email: 'adekunle@example.com',
        //         role: 'creator',
        //         password: await Hash.make('password'),
        //     },
        //     {
        //         id: '00000000-0000-4000-8001-000000000006',
        //         firstName: 'Ify',
        //         lastName: 'Okoro',
        //         email: 'ify@example.com',
        //         role: 'creator',
        //         password: await Hash.make('password'),
        //     },
        // ], 'id')
    }
}
