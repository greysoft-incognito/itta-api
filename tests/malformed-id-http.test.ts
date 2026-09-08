import { describe, expect, it } from 'vitest'

import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'

/**
 * §8.ac — a malformed id is "not found", not "server error".
 *
 * Ids are uuids, so a non-uuid path segment makes Postgres raise 22P02
 * (invalid_text_representation) and that surfaced as a 500. Any stale or
 * mistyped link therefore read to the user as "Server error, please try again"
 * and the frontend's `isServerGap()` could not tell a genuine outage from a bad
 * id. The row cannot exist, so the honest answer is 404.
 */
describe('§8.ac malformed ids', () => {
  const cases: [string, string][] = [
    ['designs', '/api/designs/probe'],
    ['catalogs', '/api/catalogs/probe'],
    ['sew posts', '/api/sew-posts/probe'],
  ]

  for (const [label, path] of cases) {
    it(`404s rather than 500s on a non-uuid ${label} id`, async () => {
      const res = await apiRequest(app).get(path)

      expect(res.status).toBe(404)
    })
  }

  it('still 404s a well-formed id that does not exist', async () => {
    const res = await apiRequest(app).get('/api/designs/0f3f4c2e-0000-4000-8000-000000000000')

    expect(res.status).toBe(404)
  })
})
