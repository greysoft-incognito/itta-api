import { BaseController } from '@controllers/BaseController'
import { ittaDataStore, JobStatus, UserRole } from 'src/app/services/IttaDataStore'

type ApiPayload<T> = {
    data: T
    message?: string
}

function ok<T> (data: T, message = 'OK'): ApiPayload<T> {
    return { data, message }
}

/**
 * IttaController
 */
export default class IttaController extends BaseController {
    health () {
        return ok({ status: 'OK' })
    }

    login () {
        const body = this.body as { email?: string, password?: string, role?: UserRole }
        const session = ittaDataStore.login(body.email ?? '', body.password ?? '', body.role)

        return ok(session, session ? 'Authenticated' : 'Invalid credentials')
    }

    register () {
        const body = this.body as { email?: string, password?: string, role?: UserRole, name?: string }
        const session = ittaDataStore.register(
            body.email ?? '',
            body.password ?? '',
            body.role ?? 'customer',
            body.name
        )

        return ok(session, 'Account created')
    }

    me () {
        const headers = this.ctx?.req?.headers as { authorization?: string } | undefined
        
return ok(ittaDataStore.me(headers?.authorization), 'Current session')
    }

    customerProfile () {
        return ok(ittaDataStore.customerProfile())
    }

    updateCustomerProfile () {
        return ok(ittaDataStore.updateCustomerProfile(this.body))
    }

    fashioneerProfile () {
        return ok(ittaDataStore.fashioneerProfile())
    }

    updateFashioneerProfile () {
        return ok(ittaDataStore.updateFashioneerProfile(this.body))
    }

    searchDesigns () {
        return ok(ittaDataStore.searchDesigns(this.body))
    }

    designDetail () {
        return ok(ittaDataStore.design(String(this.params.id)), 'Design detail')
    }

    designByTag () {
        return ok(ittaDataStore.designByTag(String(this.params.tag)), 'Design by tag')
    }

    createDesign () {
        return ok(ittaDataStore.createDesign(this.body), 'Design created')
    }

    bookmarkDesign () {
        return ok(ittaDataStore.bookmarkDesign(String(this.params.id)), 'Bookmark toggled')
    }

    fabrics () {
        return ok(ittaDataStore.fabrics())
    }

    fabricDetail () {
        return ok(ittaDataStore.fabric(String(this.params.id)), 'Fabric detail')
    }

    fabricByTag () {
        return ok(ittaDataStore.fabricByTag(String(this.params.tag)), 'Fabric by tag')
    }

    requests () {
        return ok(ittaDataStore.requests())
    }

    requestDetail () {
        return ok(ittaDataStore.request(String(this.params.id)), 'Request detail')
    }

    createRequest () {
        return ok(ittaDataStore.createRequest(this.body), 'Request created')
    }

    bidsForRequest () {
        return ok(ittaDataStore.bidsForRequest(String(this.params.id)))
    }

    createBid () {
        return ok(ittaDataStore.createBid(this.body), 'Bid created')
    }

    markBidViewed () {
        return ok(ittaDataStore.markBidViewed(String(this.params.id)), 'Bid marked as viewed')
    }

    jobs () {
        return ok(ittaDataStore.jobs())
    }

    createJob () {
        return ok(ittaDataStore.createJob(this.body), 'Job created')
    }

    updateJobStatus () {
        const body = this.body as { status?: JobStatus }
        
return ok(ittaDataStore.updateJobStatus(String(this.params.id), body.status ?? 'pending'), 'Job updated')
    }

    requestJobExtension () {
        const body = this.body as { newDate?: string }
        
return ok(ittaDataStore.requestExtension(String(this.params.id), body.newDate ?? ''), 'Extension requested')
    }

    addJobProgress () {
        return ok(ittaDataStore.addProgressUpdate(String(this.params.id), this.body), 'Progress updated')
    }

    measurements () {
        return ok(ittaDataStore.measurements())
    }

    updateMeasurement () {
        return ok(ittaDataStore.updateMeasurement(String(this.params.id), this.body), 'Measurement updated')
    }

    measurementByCode () {
        return ok(ittaDataStore.lookupMeasurementCode(String(this.params.code)), 'Measurement code lookup')
    }

    notifications () {
        return ok(ittaDataStore.notifications())
    }

    markNotificationRead () {
        return ok(ittaDataStore.markNotificationRead(String(this.params.id)), 'Notification marked as read')
    }
}
