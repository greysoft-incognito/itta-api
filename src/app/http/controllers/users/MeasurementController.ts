import { MEASUREMENT_ZONE_KEYS, sanitizeZoneValues, zoneRangeError } from 'src/app/support/measurement-zones'

import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Measurement } from '@app/models/Measurement'
import MeasurementCollection from 'src/app/http/resources/MeasurementCollection'
import MeasurementResource from 'src/app/http/resources/MeasurementResource'
import { RequestException } from '@arkstack/common'
import { assertOwner } from 'src/app/http/authorization'

/**
 * MeasurementController
 *
 * Role-owned measurement profiles for clients. Each client keeps one or more
 * profiles, exactly one of which is the default; zone values are validated
 * against documented ranges and stored in centimetres. Backs the frontend
 * `measurementsApi`.
 */
export default class MeasurementController extends BaseController {
    /** List the authenticated client's profiles, default first. */
    async index() {
        const profiles = await this.ownedQuery()
            .orderBy([{ isDefault: 'desc' }, { id: 'asc' }])
            .get()

        return new MeasurementCollection(profiles).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /**
     * @param measurement
     */
    @Bind()
    async show(measurement: Measurement) {
        assertOwner(measurement.userId, this.userId())

        return this.respond(measurement)
    }

    /**
     * Create a profile. The client's first profile becomes the default.
     */
    async create() {
        const data = await this.validate({
            label: ['required', 'string'],
            unitPreference: ['nullable', 'in:cm,in'],
        })
        const userId = this.userId()

        const measurement = await Measurement.transaction(async () => {
            const isFirst = (await this.ownedQuery().count()) === 0

            return new Measurement().fill({
                userId,
                label: data.label,
                unitPreference: data.unitPreference ?? 'cm',
                values: {},
                isDefault: isFirst,
            }).save()
        })

        return this.respond(measurement, 'Measurement profile created', 201)
    }

    /**
     * Rename a profile and/or change its unit preference.
     *
     * @param measurement
     */
    @Bind()
    async update(measurement: Measurement) {
        assertOwner(measurement.userId, this.userId())

        const data = await this.validate({
            label: ['nullable', 'string'],
            unitPreference: ['nullable', 'in:cm,in'],
        })
        await measurement.fill(data).save()

        return this.respond(measurement, 'Measurement profile updated', 202)
    }

    /**
     * Merge zone values (centimetres) into a profile, validating each against
     * its documented range.
     *
     * @param measurement
     */
    @Bind()
    async setZones(measurement: Measurement) {
        assertOwner(measurement.userId, this.userId())

        const { zone, value } = await this.validate({
            zone: ['required', 'string'],
            value: ['required', 'numeric']
        })
        const updates = sanitizeZoneValues({ [zone]: value })

        if (!Object.keys(updates).length) {
            throw new RequestException(`Provide at least one measurement zone: ${MEASUREMENT_ZONE_KEYS.join(', ')}`, 422)
        }
        for (const [zone, value] of Object.entries(updates)) {
            const error = zoneRangeError(zone, value)
            if (error) throw new RequestException(error, 422)
        }

        await measurement.fill({ values: { ...(measurement.values ?? {}), ...updates } }).save()

        return this.respond(measurement, 'Measurements updated')
    }

    /**
     * Promote a profile to the client's default, demoting the previous one in
     * the same transaction so exactly one default ever exists.
     *
     * @param measurement
     */
    @Bind()
    async setDefault(measurement: Measurement) {
        assertOwner(measurement.userId, this.userId())

        await Measurement.transaction(async () => {
            // Iterate rather than bulk-update: a 0-row update throws, and a client
            // may have no other profiles to demote.
            const others = await this.ownedQuery().whereKeyNot('id', measurement.id).get()
            for (const other of others.all()) {
                if (other.isDefault) await other.fill({ isDefault: false }).save()
            }
            await measurement.fill({ isDefault: true }).save()
        })

        return this.respond(measurement, 'Default profile updated')
    }

    /**
     * Delete a profile. If it was the default, promote another profile so the
     * client always keeps a default.
     *
     * @param measurement
     */
    @Bind()
    async destroy(measurement: Measurement) {
        assertOwner(measurement.userId, this.userId())

        await Measurement.transaction(async () => {
            await measurement.delete()

            if (measurement.isDefault) {
                const next = await this.ownedQuery().orderBy({ id: 'asc' }).first()
                if (next) await next.fill({ isDefault: true }).save()
            }
        })

        return this.ctx.res.status(204).send()
    }

    private userId(): string {
        return this.ctx.req.user!.id
    }

    private ownedQuery() {
        return Measurement.query().whereKey('userId', this.userId())
    }

    private respond(measurement: Measurement, message = 'OK', code = 200) {
        const resource = new MeasurementResource(measurement).additional({ status: 'success', message, code })

        return code === 200 ? resource : resource.response().setStatusCode(code)
    }
}
