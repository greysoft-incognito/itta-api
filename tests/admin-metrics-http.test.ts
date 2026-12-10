import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeUser(role: 'client' | 'admin') {
  const model = await new User()
    .fill({
      firstName: 'Met',
      lastName: role,
      email: `met-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  return { model, token: (await auth.create(model)).token }
}

describe('Admin metrics overview HTTP', () => {
  afterEach(async () => {
    for (const id of userIds) await User.query().where({ id }).delete()
    userIds.length = 0
  })

  it('returns a structured overview for metrics.view, gated otherwise', async () => {
    const admin = await makeUser('admin')
    const member = await makeUser('client')

    const res = await apiRequest(app).get('/api/admin/metrics').auth(admin.token)

    expect(res.status, res.text).toBe(200)
    const d = res.body.data

    expect(d.users.total).toBeGreaterThanOrEqual(2)
    expect(d).toHaveProperty('revenue.gmv')
    expect(d).toHaveProperty('queues.openReports')
    expect(d).toHaveProperty('marketplaceOrders')
    expect(Array.isArray(d.recentActivity)).toBe(true)

    // gated
    expect((await apiRequest(app).get('/api/admin/metrics').auth(member.token)).status).toBe(403)
  })

  it('returns a gap-free series per metric for the requested range', async () => {
    const admin = await makeUser('admin')

    const res = await apiRequest(app).get('/api/admin/metrics/series?range=7d').auth(admin.token)

    expect(res.status, res.text).toBe(200)
    const d = res.body.data

    expect(d.range).toBe('7d')
    expect(d.unit).toBe('day')
    expect(d.buckets).toHaveLength(7)

    const signups = d.metrics.find((m: { key: string }) => m.key === 'signups')

    expect(signups.points).toHaveLength(7)
    expect(signups.points[6]).toBeGreaterThanOrEqual(1)
    expect(signups.total).toBeGreaterThanOrEqual(1)

    for (const metric of d.metrics) expect(metric.points).toHaveLength(7)
  })

  it('falls back to 30 days and buckets longer ranges by week and month', async () => {
    const admin = await makeUser('admin')

    const fallback = await apiRequest(app)
      .get('/api/admin/metrics/series?range=bogus')
      .auth(admin.token)
    const quarter = await apiRequest(app)
      .get('/api/admin/metrics/series?range=90d')
      .auth(admin.token)
    const year = await apiRequest(app).get('/api/admin/metrics/series?range=12m').auth(admin.token)

    expect(fallback.body.data.buckets).toHaveLength(30)
    expect(quarter.body.data.unit).toBe('week')
    expect(quarter.body.data.buckets).toHaveLength(13)
    expect(year.body.data.unit).toBe('month')
    expect(year.body.data.buckets).toHaveLength(12)
  })

  it('returns bounded breakdowns', async () => {
    const admin = await makeUser('admin')
    const member = await makeUser('client')

    const res = await apiRequest(app).get('/api/admin/metrics/breakdowns').auth(admin.token)

    expect(res.status, res.text).toBe(200)

    const roles = res.body.data.find((b: { key: string }) => b.key === 'usersByRole')

    expect(roles.items.length).toBeGreaterThan(0)
    for (const breakdown of res.body.data) expect(breakdown.items.length).toBeLessThanOrEqual(9)

    expect(
      (await apiRequest(app).get('/api/admin/metrics/breakdowns').auth(member.token)).status,
    ).toBe(403)
  })

  it('serves the dashboard off the admin host but keeps the rest of /admin hidden', async () => {
    const admin = await makeUser('admin')
    const configured = process.env.ADMIN_HOST

    process.env.ADMIN_HOST = 'admin.itta.ng'

    try {
      const offHost = (path: string) =>
        apiRequest(app).get(path).set('Origin', 'https://itta.ng').auth(admin.token)

      expect((await offHost('/api/admin/me')).status).toBe(200)
      expect((await offHost('/api/admin/metrics')).status).toBe(200)
      expect((await offHost('/api/admin/metrics/series')).status).toBe(200)
      expect((await offHost('/api/admin/users')).status).toBe(404)
    } finally {
      process.env.ADMIN_HOST = configured
    }
  })
})
