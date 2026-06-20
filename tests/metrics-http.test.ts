import { describe, expect, it } from 'vitest'

import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'

describe('Prometheus metrics endpoint', () => {
    it('exposes the text exposition format', async () => {
        // Generate a request so the request counter has data.
        await apiRequest(app).get('/api/marketplace')

        const res = await apiRequest(app).get('/api/metrics')
        expect(res.status).toBe(200)
        expect(res.text).toContain('process_uptime_seconds')
        expect(res.text).toContain('http_requests_total')
        expect(res.text).toContain('http_request_duration_seconds_bucket')
    })
})
