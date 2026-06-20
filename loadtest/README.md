# Load tests (P12E)

Smoke load test for the read-heavy list/search/chat endpoints, using
[k6](https://k6.io) (a standalone binary — no repo dependency).

```sh
# install k6 (macOS): brew install k6
BASE_URL=https://staging.example.com TOKEN=<jwt> k6 run loadtest/k6-smoke.js

# heavier run
K6_VUS=100 K6_DURATION=5m BASE_URL=... TOKEN=... k6 run loadtest/k6-smoke.js
```

The run **fails** (non-zero exit) if the error rate exceeds 1% or p95 latency
exceeds 800ms — wire it into CI/staging gating and adjust the thresholds in
`k6-smoke.js` to your budget. `TOKEN` is a logged-in user's bearer token; without
it the authenticated chat endpoint is skipped.
