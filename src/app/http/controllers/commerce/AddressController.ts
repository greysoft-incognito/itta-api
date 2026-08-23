import { Address } from '@app/models/Address'
import AddressCollection from 'src/app/http/resources/AddressCollection'
import AddressResource from 'src/app/http/resources/AddressResource'
import { BaseController } from '@controllers/BaseController'
import { assertOwner } from 'src/app/http/authorization'

/**
 * AddressController
 *
 * A user's shipping / fitting addresses. Exactly one default is maintained
 * transactionally (first address defaults; promoting one demotes the rest;
 * deleting the default promotes another).
 */
export default class AddressController extends BaseController {
    async index () {
        const addresses = await this.owned()
            .orderBy([{ isDefault: 'desc' }, { id: 'asc' }])
            .get()

        return new AddressCollection(addresses).additional({ status: 'success', message: 'OK', code: 200 })
    }

    async create () {
        const data = await this.validateAddress(true)
        const userId = this.userId()

        const address = await Address.transaction(async () => {
            const isFirst = (await this.owned().count()) === 0
            const created = await new Address().fill({ ...data, userId, isDefault: isFirst }).save()
            if (!isFirst && data.isDefault) await this.promote(created)

            return created
        })

        return this.respond(address, 'Address added', 201)
    }

    async update () {
        const address = await this.ownedAddress()
        const data = await this.validateAddress(false)

        await Address.transaction(async () => {
            await address.fill(data).save()
            if (data.isDefault) await this.promote(address)
        })

        return this.respond(address, 'Address updated')
    }

    async setDefault () {
        const address = await this.ownedAddress()
        await Address.transaction(() => this.promote(address))

        return this.respond(address, 'Default address updated')
    }

    async destroy () {
        const address = await this.ownedAddress()

        await Address.transaction(async () => {
            await address.delete()
            if (address.isDefault) {
                const next = await this.owned().orderBy({ id: 'asc' }).first()
                if (next) await next.fill({ isDefault: true }).save()
            }
        })

        return this.ctx.res.status(204).send()
    }

    /** Make `address` the user's only default. */
    private async promote (address: Address): Promise<void> {
        await this.owned().whereKeyNot('id', address.id).update({ isDefault: false })
        if (!address.isDefault) await address.fill({ isDefault: true }).save()
    }

    private validateAddress (creating: boolean) {
        const rule = creating ? 'required' : 'nullable'

        return this.validate({
            label: ['nullable', 'string'],
            recipientName: ['nullable', 'string'],
            phone: ['nullable', 'string'],
            line1: [rule, 'string'],
            line2: ['nullable', 'string'],
            city: [rule, 'string'],
            state: [rule, 'string'],
            country: ['nullable', 'string'],
            postalCode: ['nullable', 'string'],
            // Rider-routing coordinates (§8.z). Optional by design — Nigerian
            // addresses are frequently descriptive, so a run must stay quotable
            // and workable from the text address + phone alone.
            lat: ['nullable', 'numeric'],
            lng: ['nullable', 'numeric'],
            isDefault: ['nullable', 'boolean'],
        })
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }

    private owned () {
        return Address.query().whereKey('userId', this.userId())
    }

    private async ownedAddress (): Promise<Address> {
        const address = await Address.query().findOrFail(String(this.params.address))
        assertOwner(address.userId, this.userId())

        return address
    }

    private respond (address: Address, message = 'OK', code = 200) {
        const resource = new AddressResource(address).additional({ status: 'success', message, code })

        return code === 200 ? resource : resource.response().setStatusCode(code)
    }
}
