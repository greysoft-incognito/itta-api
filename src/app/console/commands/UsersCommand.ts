import * as dayjsModule from 'dayjs'

import { Hash, Logger, interopDefault } from '@arkstack/common'

import { Command } from '@h3ravel/musket'
import { KycProfile } from 'src/app/models/KycProfile'
import { PersonalAccessToken } from 'src/app/models/PersonalAccessToken'
import { QueryBuilder } from 'arkormx'
import { Role } from 'src/app/models/Role'
import { SendNotification } from 'src/app/jobs'
import { User } from 'src/app/models/User'
import { UserRole } from 'src/app/models/UserRole'
import { UserTwoFactor } from 'src/app/models/UserTwoFactor'
import { perPage } from '@arkstack/common'
import { syncPlanCatalog } from 'src/app/support/features'
import { syncRbacCatalog } from 'src/app/support/permissions'

const dayjs = interopDefault(dayjsModule)

export class UsersCommand extends Command {
    signature = `users
        {userId? : The ID of the user to manage, will prompt if not provided)}
        {--p|perPage=20 : Number of users to show per page when prompting.}
        {--s|search? : Search term for filtering users.}
        {--r|role? : Filter users by account type. [user,admin]}
    `

    description = 'Manage users through an interactive prompt'

    async handle() {
        let userId: string | undefined = this.argument('userId')
        const search = this.option('search')
        const role = this.option('role')

        if (!userId) {
            let page = 1

            while (!userId) {
                const data = await this.fetchUsers(
                    page,
                    perPage(this.options()),
                    search,
                    role
                )

                const choices = data.data.all().map((user) => ({
                    name: `${user.getAttribute('name')}`.trim(),
                    value: user.id,
                }))

                if (page > 1) {
                    choices.unshift({
                        name: Logger.log('← Previous Page', 'green', false),
                        value: 'previous',
                    })
                }

                if (data.meta.currentPage < data.meta.lastPage) {
                    choices.push({
                        name: Logger.log('Next Page →', 'green', false),
                        value: 'next',
                    })
                }

                choices.push({
                    name: Logger.log('✖ Exit', 'red', false),
                    value: 'exit',
                })

                const selected = await this.choice(
                    `Choose a user to manage (page ${data.meta.currentPage} of ${data.meta.lastPage}):`,
                    choices,
                )

                if (selected === 'next') {
                    page += 1
                    continue
                }

                if (selected === 'previous') {
                    page -= 1
                    continue
                }

                if (selected === 'exit') {
                    Logger.info('Exiting user management.', true)

                    return
                }

                userId = selected
            }
        }

        if (userId) {
            const user = await User
                .query()
                .with(['roles', 'permissionOverrides'])
                .where({ [userId.includes('@') ? 'email' : 'id']: userId })
                .firstOrFail()

            const action = await this.choice(
                `Selected user: ${user.getAttribute('name')}. Choose an action:`, [
                { name: 'Details', value: 'view' },
                { name: 'Edit', value: 'edit' },
                { name: 'Send Notification', value: 'notify' },
                { name: 'Delete User', value: 'delete' },
                { name: 'Grant Super Admin', value: 'superadmin' },
                { name: 'KYC', value: 'kyc' },
                { name: Logger.log('✖ Exit', 'red', false), value: 'exit' },
            ])

            if (action === 'view') {
                await this.viewUser(user)
            } else if (action === 'delete') {
                await this.deleteUser(user)
            } else if (action === 'notify') {
                await SendNotification.dispatch({
                    channel: 'email',
                    recipient: user.email,
                    template: 'Hello, this is a test message for {name}',
                    subject: 'Test Subject',
                    data: user,
                })
                this.info('Notification dispatched.')
                process.exit(0)
            } else if (action === 'edit') {
                await this.editUser(user)
            } else if (action === 'superadmin') {
                await syncRbacCatalog()
                await syncPlanCatalog()
                const role = await Role.query().where({ key: 'superadmin' }).first()
                if (role) {
                    await UserRole.query().firstOrCreate(
                        { userId: user.id, roleId: role.id },
                        { userId: user.id, roleId: role.id },
                    )
                    this.success(`Super admin role has been granted to ${user.getAttribute('name')}`)
                } else {
                    this.error('Super admin role does not exist')
                }
            } else if (action === 'kyc') {
                await this.kyc(user)
            }
        }
    }

    async fetchUsers(page = 1, perPage = 20, search?: string, role?: string) {
        const data = await User.query()
            .when(search, e => e.whereRaw(`
                    LOWER("firstname") LIKE ? OR
                    LOWER("lastname") LIKE ? OR
                    CONCAT_WS(' ', LOWER("firstname"), LOWER("lastname")) LIKE ?
                `, Array(3).fill(`%${String(search).toLowerCase()}%`)))
            .when(role === 'admin', q => q.where((e: QueryBuilder<User>) => {
                e.having('rolesExists', true).orHaving('permissionOverridesExists', true)
            }))
            .withExists(['roles', 'permissionOverrides'])
            .select({
                id: true,
                firstName: true,
                lastName: true,
            }).paginate(perPage, page)
        if (data.meta.total < 1) {
            Logger.error('No users found.', true)
        }

        return data
    }

    async editUser(user: User) {
        const fields = ['First Name', 'Last Name', 'Date Of Birth', 'Email', 'Phone', 'Password', Logger.log('✖ Exit', 'red', false)]
        let field = await this.choice('Which field do you want to edit?', fields)

        do {
            if (field.includes('Exit')) {
                Logger.info('Exiting edit mode.', true)
            }

            const key = str(field).camel().value()
            const def = user.getAttribute(key) as string

            if (key) {
                const val = field === 'Password'
                    ? await Hash.make(await this.secret(`Enter new value for ${field}:`, '*'))
                    : await this.ask(`Enter new value for ${field}:`, def)

                if (val) {
                    await user.fill({ [key]: val }).save()
                    this.success(`${field} updated successfully.`)
                } else {
                    this.error('No value entered. Update cancelled.')
                }
            } else {
                this.error('No field selected. Update cancelled.')
            }

            field = await this.choice('Which field do you want to edit?', fields)
        } while (!field.includes('Exit'))
    }

    async viewUser(user: User) {
        const [session, twoFa] = await Promise.all([
            PersonalAccessToken.query()
                .where({ userId: user.id })
                .latest('lastUsedAt')
                .first(),
            UserTwoFactor.query()
                .where({ userId: user.id })
                .first(),
        ])

        const fields: Array<[string, string]> = [
            ['ID', String(user.id)],
            ['Name', String(user.name)],
            ['Email', String(user.email)],
            ['Phone', String(user.phone || 'N/A')],
            ['Is Admin', user.getAttribute('roles') || user.getAttribute('permissionOverrides') ? 'Yes' : 'No'],
            ['Avatar URL', String(user.getAttribute('avatarUrl') || 'N/A')],
            ['Two-Factor Method', String(twoFa?.method || 'N/A')],
            ['Two-Factor Enabled At', twoFa?.enabledAt ? dayjs(twoFa.enabledAt).format('YYYY-MM-DD h:MM A') : 'N/A'],
            ['Created At', dayjs(user.createdAt).format('YYYY-MM-DD h:MM A')],
            ['Last Login', dayjs(session?.lastUsedAt ?? new Date()).format('YYYY-MM-DD h:MM A')],
        ]

        console.log(fields.map(([label, value]) => Logger.log([
            [label, ['cyan', 'bold']], [`${value}`, 'white'],
        ], ': ', false)).join('\n'))
    }

    async deleteUser(user: User) {
        const confirm = await this.confirm(`Are you sure you want to delete user ${user.name}? This action cannot be undone.`, false)

        if (confirm) {
            await User.query().where({ id: user.id }).delete()
            Logger.success(`User ${user.name} has been deleted.`, true)
        } else {
            Logger.info('User deletion cancelled.', true)
        }
    }

    async kyc(user: User) {
        const kyc = await KycProfile.query()
            .where({ userId: user.id })
            .get()

        if (kyc.count() > 0) {
            console.log(kyc.map((e, i) => {
                return [
                    i > 0 ? ['\n======', ''] : undefined as unknown as [],
                    ['Name', String(e.legalName)],
                    ['DOB', String(e.dateOfBirth)],
                    ['BVN', String(e.bvn)],
                    ['Tier', e.tier.toString()],
                    ['Owner Type', e.ownerType],
                    ['Status', e.status],
                    ['Created At', e.createdAt.toISOString()],
                ].filter(Boolean).map(([label, value]) => Logger.log([
                    [label, [label.includes('==') ? 'gray' : 'cyan', 'bold']], [`${value}`, 'white'],
                ], value ? ': ' : '', false)).join('\n')
            }).join('\n', ''))
            const action = await this.choice('Manage KYC', [
                { name: 'Reset', value: 'reset' },
                { name: 'Exit', value: 'exit' }
            ])

            if (action === 'exit') {
                process.exit(0)
            } else if (action === 'reset') {
                const id = await this.choice('Manage', kyc.map(e => ({
                    name: e.legalName!, value: e.id
                })).all())
                const spin = this.spinner('Reseting').start()
                await KycProfile.query().where({ id }).delete()
                spin.succeed('Reset Complete')
                process.exit(0)
            }
        } else {
            this.info('No KYC Records Found!')
            process.exit(0)
        }
    }
}