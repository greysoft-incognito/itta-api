import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { Server } from 'node:http'
import { app } from '../src/core/bootstrap'

let server: Server
let baseUrl: string

async function apiRequest (path: string, init?: RequestInit) {
    const response = await fetch(`${baseUrl}${path}`, {
        headers: {
            accept: 'application/json',
            'content-type': 'application/json',
            ...init?.headers,
        },
        ...init,
    })
    const body = await response.json()

    return { response, body }
}

describe('starter template', () => {
    beforeAll(async () => {
        await app.startup(3000, true)

        server = await new Promise<Server>((resolve) => {
            const instance = app.getAppInstance().listen(0, () => resolve(instance))
        })
        const address = server.address()
        const port = typeof address === 'object' && address ? address.port : 0
        baseUrl = `http://127.0.0.1:${port}`
    })

    afterAll(async () => {
        await new Promise<void>((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve())
        })
    })

    it('runs a basic assertion', () => {
        expect(1 + 1).toBe(2)
    })

    it('can test a route', async () => {
        const { response, body } = await apiRequest('/api')

        expect(response.status).toBe(200)
        expect(response.headers.get('x-request-id')).toBeTruthy()
        expect(body).toEqual({
            data: { status: 'OK' },
            message: 'OK',
        })
    })

    it('reports process health without querying domain data', async () => {
        const { response, body } = await apiRequest('/api/health', {
            headers: {
                'x-request-id': 'phase-0-health-check',
            },
        })

        expect(response.status).toBe(200)
        expect(response.headers.get('x-request-id')).toBe('phase-0-health-check')
        expect(body).toMatchObject({
            data: {
                status: 'ok',
                service: 'itta-api',
            },
        })
    })

    it('requires authentication for the current-user contract', async () => {
        const { response, body } = await apiRequest('/api/auth/me')

        expect(response.status).toBe(401)
        expect(body).toMatchObject({
            status: 'error',
            code: 401,
            message: 'Unauthenticated',
        })
    })

    it('protects design mutations', async () => {
        const { response, body } = await apiRequest('/api/designs', {
            method: 'POST',
            body: JSON.stringify({ title: 'Unsafe design', price: 1000 }),
        })

        expect(response.status).toBe(401)
        expect(body).toMatchObject({
            status: 'error',
            code: 401,
        })
    })

    it('does not expose direct user CRUD', async () => {
        const { response, body } = await apiRequest('/api/users')

        expect(response.status).toBe(404)
        expect(body).toMatchObject({
            status: 'error',
            code: 404,
        })
    })

    it('does not expose removed profile route names', async () => {
        const removedRoutes = await Promise.all([
            apiRequest('/api/customer-profiles'),
            apiRequest('/api/fashioneers'),
        ])

        for (const route of removedRoutes) {
            expect(route.response.status).toBe(404)
        }
    })

    it('requires authentication for the private profile contract', async () => {
        const reads = await Promise.all([
            apiRequest('/api/me/profile'),
            apiRequest('/api/me/profile', {
                method: 'PUT',
                body: JSON.stringify({ location: 'Lagos' }),
            }),
        ])

        for (const route of reads) {
            expect(route.response.status).toBe(401)
        }
    })

    it('does not expose independent profile creation or deletion', async () => {
        const removedMutations = await Promise.all([
            apiRequest('/api/clients', {
                method: 'POST',
                body: JSON.stringify({ location: 'Lagos' }),
            }),
            apiRequest('/api/creators', {
                method: 'POST',
                body: JSON.stringify({ location: 'Lagos' }),
            }),
            apiRequest('/api/clients/profile-id', { method: 'DELETE' }),
            apiRequest('/api/creators/profile-id', { method: 'DELETE' }),
        ])

        for (const route of removedMutations) {
            expect(route.response.status).toBe(404)
        }
    })

    it('does not expose client-created activities', async () => {
        const { response, body } = await apiRequest('/api/activities', {
            method: 'POST',
            body: JSON.stringify({ type: 'forged', title: 'Forged activity' }),
        })

        expect(response.status).toBe(404)
        expect(body).toMatchObject({
            status: 'error',
            code: 404,
        })
    })
})
