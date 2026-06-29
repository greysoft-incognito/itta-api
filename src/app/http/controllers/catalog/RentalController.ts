import { BaseController } from '@controllers/BaseController'
import { RentalItem } from '@app/models/RentalItem'
import RentalItemCollection from '../../resources/RentalItemCollection'
import RentalItemResource from '../../resources/RentalItemResource'
import { RequestException } from '@arkstack/common'
import { bookedWindowsFor, rentalTerms, setRentalTerms } from '@app/support/rentals'

/**
 * RentalController
 *
 * Public rental catalog behind `/rentals`: browse (optionally filtered by
 * category), item detail (with derived booked windows), and the current rental
 * terms. Admin re-publishes terms via `setTerms` (gated upstream).
 */
export default class RentalController extends BaseController {
    /** GET /rentals — published rental items, optionally filtered by `category`. */
    async index () {
        const category = this.query.category != null ? String(this.query.category) : null

        const items = (await RentalItem.query()
            .where({ published: true })
            .when(category != null && category !== 'all', e => e.where({ category }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .get()).all()

        return new RentalItemCollection(items).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** GET /rentals/terms/current — the current rental terms (static; precedes :rental). */
    async terms () {
        const terms = await rentalTerms()

        return { status: 'success', message: 'OK', code: 200, data: terms }
    }

    /** GET /rentals/:rental — one item plus its active booked windows. */
    async show () {
        const item = await RentalItem.query().where({ id: String(this.params.rental), published: true }).first()
        if (!item) throw new RequestException('Rental item not found', 404)

        item.setAttribute('bookedWindows', await bookedWindowsFor(item.id))

        return new RentalItemResource(item).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** PUT /admin/settings/rental-terms — re-publish the rental terms. */
    async setTerms () {
        const data = await this.validate({
            version: ['required', 'string'],
            content: ['required', 'string'],
            publishedAt: ['nullable', 'string'],
        })
        const body = this.body as { required?: { id: string, label: string }[] }

        const terms = await setRentalTerms({
            version: String(data.version),
            content: String(data.content),
            publishedAt: data.publishedAt ? String(data.publishedAt) : new Date().toISOString(),
            required: Array.isArray(body.required) ? body.required : [],
        })

        return { status: 'success', message: 'Rental terms updated', code: 200, data: terms }
    }
}
