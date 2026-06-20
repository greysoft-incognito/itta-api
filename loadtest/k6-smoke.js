import { check, sleep } from 'k6'

// k6 load test for the read-heavy list/search/chat endpoints (P12E).
//
// Usage:
//   BASE_URL=https://staging.example.com TOKEN=<jwt> k6 run loadtest/k6-smoke.js
//
// TOKEN is a logged-in user's bearer token (for the authenticated chat endpoints).
// Tune VUs/duration via K6_VUS / K6_DURATION. Thresholds fail the run if the
// latency/error budget is exceeded.
import http from 'k6/http'

const BASE = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const TOKEN = __ENV.TOKEN || ''
const authHeaders = TOKEN ? { headers: { Authorization: `Bearer ${TOKEN}` } } : {}

export const options = {
  vus: Number(__ENV.K6_VUS || 25),
  duration: __ENV.K6_DURATION || '1m',
  thresholds: {
    http_req_failed: ['rate<0.01'],      // < 1% errors
    http_req_duration: ['p(95)<800'],    // 95% under 800ms
  },
}

export default function () {
  // Marketplace list (public)
  check(http.get(`${BASE}/api/marketplace`), { 'marketplace 200': (r) => r.status === 200 })

  // Marketplace search/filter (public)
  check(http.get(`${BASE}/api/marketplace?q=ankara`), { 'search 200': (r) => r.status === 200 })

  // Chat: conversation list (auth) — only when a token is supplied
  if (TOKEN) {
    const res = http.get(`${BASE}/api/conversations`, authHeaders)
    check(res, { 'conversations 200': (r) => r.status === 200 })
  }

  sleep(1)
}
