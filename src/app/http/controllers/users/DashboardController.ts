import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { DirectSewRequest } from '@app/models/DirectSewRequest'
import { Job } from '@app/models/Job'

/**
 * DashboardController
 *
 * A role-appropriate summary for the authenticated user: order/job counts plus,
 * for tailors, inbox load, earnings, and reputation. Computed server-side so
 * the app no longer derives these from full list payloads.
 */
export default class DashboardController extends BaseController {
    async show () {
        const user = this.ctx.req.user!

        return user.role === 'tailor'
            ? this.tailorDashboard(user.id)
            : this.clientDashboard(user.id)
    }

    private async clientDashboard (userId: string) {
        const profile = await ClientProfile.query().where({ userId }).first()
        const active = profile ? Number(await Job.query().where({ clientId: profile.id, status: 'active' }).count()) : 0
        const completed = profile ? Number(await Job.query().where({ clientId: profile.id, status: 'completed' }).count()) : 0

        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: {
                role: 'client',
                orders: { active, completed, total: active + completed },
            },
        }
    }

    private async tailorDashboard (userId: string) {
        const profile = await TailorProfile.query().where({ userId }).first()
        const active = profile ? Number(await Job.query().where({ providerId: profile.id, status: 'active' }).count()) : 0
        const completedOrders = profile
            ? (await Job.query().where({ providerId: profile.id, status: 'completed' }).get()).all()
            : []
        const newRequests = Number(await DirectSewRequest.query().where({ providerId: userId, status: 'pending' }).count())
        const earnings = completedOrders.reduce((total, order) => total + Number(order.price ?? 0), 0)

        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: {
                role: 'tailor',
                jobs: { active, completed: completedOrders.length, total: active + completedOrders.length },
                newRequests,
                earnings,
                rating: Number(profile?.rating ?? 0),
                reviewCount: Number(profile?.reviewCount ?? 0),
                reliabilityScore: Number(profile?.reliabilityScore ?? 0),
            },
        }
    }
}
