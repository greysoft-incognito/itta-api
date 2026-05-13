import 'clear-router/decorators/setup'

import { Controller as BaseController, Request } from 'clear-router'
import { beforeEach, describe, it } from 'vitest'
import { Server } from 'node:http'
import express, { Router as ExRouter } from 'express'

import { Bind } from 'clear-router/decorators'
import { Container } from 'clear-router/decorators'
import { Router } from 'clear-router/express'

async function expectGet (app: express.Application, path: string, status: number, body: string) {
    const server = await new Promise<Server>((resolve) => {
        const instance = app.listen(0, () => resolve(instance))
    })
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0

    try {
        const response = await fetch(`http://127.0.0.1:${port}${path}`)
        const text = await response.text()

        if (response.status !== status) throw new Error(`Expected ${status}, received ${response.status}`)
        if (text !== body) throw new Error(`Expected ${body}, received ${text}`)
    } finally {
        await new Promise<void>((resolve) => {
            server.close(() => resolve())
        })
    }
}

describe('@Bind() — Controllers', () => {
    let app: express.Application
    let router: ExRouter

    const setupApp = async (): Promise<void> => {
        Router.apply(router)
        app.use(router)
    }

    beforeEach(() => {
        Router.reset()
        Container.clear()

        app = express()
        router = ExRouter()
        app.use(express.json())
    })

    class UserController extends BaseController {
        @Bind()
        async test (req: Request) {
            return req.url ?? ''
        }
    }

    it('can setup basic route', async () => {
        Router.get('/test', ({ res }) => res.send('OK'))
        await setupApp()
        await expectGet(app, '/test', 200, 'OK')
    })

    it('can use container injection in controllers', async () => {
        Router.get('/test/:id', [UserController, 'test'])
        await setupApp()
        await expectGet(app, '/test/1541', 200, '/test/1541')
    })
})
