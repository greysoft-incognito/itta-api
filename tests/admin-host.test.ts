import { afterEach, describe, expect, it } from 'vitest'

import { adminHost } from 'src/app/http/middlewares/adminHost'

const env = { NODE_ENV: process.env.NODE_ENV, ADMIN_HOST: process.env.ADMIN_HOST }

/** Run the gate for a request with the given Origin and Host; returns the error passed to next, if any. */
function gate(origin: string | undefined, host = 'api.itta.ng') {
  const req = {
    headers: { host, ...(origin ? { origin } : {}) },
    get: (name: string) => (name.toLowerCase() === 'origin' ? origin : undefined),
  }
  let error: unknown = 'not called'

  adminHost()(req as never, {} as never, (err?: unknown) => {
    error = err
  })

  return error
}

describe('adminHost gate', () => {
  afterEach(() => {
    process.env.NODE_ENV = env.NODE_ENV
    process.env.ADMIN_HOST = env.ADMIN_HOST
  })

  it('lets the configured admin host through and hides the surface from others', () => {
    process.env.ADMIN_HOST = 'admin.itta.ng'

    expect(gate('https://admin.itta.ng')).toBeUndefined()
    expect(gate('https://itta.ng')).toMatchObject({ statusCode: 404 })
  })

  it('accepts a localhost origin outside production only', () => {
    process.env.ADMIN_HOST = 'admin.itta.ng'

    process.env.NODE_ENV = 'development'
    expect(gate('http://localhost:5173')).toBeUndefined()
    expect(gate(undefined, '127.0.0.1:3000')).toBeUndefined()

    process.env.NODE_ENV = 'production'
    expect(gate('http://localhost:5173')).toMatchObject({ statusCode: 404 })
    expect(gate(undefined, '127.0.0.1:3000')).toMatchObject({ statusCode: 404 })
    expect(gate('https://admin.itta.ng')).toBeUndefined()
  })
})
