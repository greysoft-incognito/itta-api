import { DB, Migration } from '@arkstack/database'

/** Renames the `provider-sources` fabric handling value to `tailor-sources`. */
export default class RenameProviderSourcesFabricHandlingMigration extends Migration {
    public async up (): Promise<void> {}

    public async down (): Promise<void> {}

    public async done (direction: 'up' | 'down'): Promise<void> {
        const [from, to] =
            direction === 'up'
                ? ['provider-sources', 'tailor-sources']
                : ['tailor-sources', 'provider-sources']

        await DB.raw(
            `update direct_sew_requests set fabric_handling = '${to}' where fabric_handling = '${from}'`,
        )
    }
}
