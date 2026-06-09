import { describe, expect, it } from 'vitest'

import apiRequest from 'parasito'
import { app } from '../src/core/bootstrap'

describe('starter template', () => {

    it('runs a basic assertion', () => {
        expect(1 + 1).toBe(2)
    })

    it('can test a route', async () => {
        const response = await apiRequest(app)
            .get('/api')
            .expect(200)
            .expect({
                data: { status: 'OK' },
                message: 'OK',
            })

        expect(response.headers.get('x-request-id')).toBeTruthy()
    })

    it('reports process health without querying domain data', async () => {
        await apiRequest(app)
            .get('/api/health')
            .set('x-request-id', 'phase-0-health-check')
            .expect(200)
            .expect({
                data: {
                    status: 'ok',
                    service: 'itta-api',
                },
                status: 'success',
                message: 'OK',
                code: 200
            })
            .expect('x-request-id', 'phase-0-health-check')
    })

    it('requires authentication for the current-user contract', async () => {
        await apiRequest(app)
            .get('/api/auth/me')
            .expect(401)
            .expect({
                status: 'error',
                code: 401,
                message: 'Unauthenticated',
            })
    })

    it('protects design mutations', async () => {
        await apiRequest(app)
            .post('/api/designs')
            .send({ title: 'Unsafe design', price: 1000 })
            .expect(401)
            .contains('"status":"error","code":401')
    })

    it('does not expose direct user CRUD', async () => {
        await apiRequest(app)
            .get('/api/users')
            .expect(404)
            .contains('"status":"error","code":404')
    })

    it('does not expose removed profile route names', async () => {
        const removedRoutes = await Promise.all([
            apiRequest(app).get('/api/customer-profiles'),
            apiRequest(app).get('/api/fashioneers')
        ])

        for (const route of removedRoutes) {
            expect(route.status).toBe(404)
        }
    })

    it('requires authentication for the private profile contract', async () => {
        const reads = await Promise.all([
            apiRequest(app).get('/api/me/profile'),
            apiRequest(app).put('/api/me/profile').send({ location: 'Lagos' })
        ])

        for (const route of reads) {
            expect(route.status).toBe(401)
        }
    })

    it('does not expose independent profile creation or deletion', async () => {
        const removedMutations = await Promise.all([
            apiRequest(app).post('/api/clients').send({ location: 'Lagos' }),
            apiRequest(app).post('/api/creators').send({ location: 'Lagos' }),
            apiRequest(app).delete('/api/clients/profile-id'),
            apiRequest(app).delete('/api/creators/profile-id'),
        ])

        for (const route of removedMutations) {
            expect(route.status).toBe(404)
        }
    })

    it('does not expose client-created activities', async () => {
        await apiRequest(app)
            .post('/api/activities')
            .send({ type: 'forged', title: 'Forged activity' })
            .expect(404)
            .contains('"status":"error","code":404')
    })
})
