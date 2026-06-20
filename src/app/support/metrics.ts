// Thin, dependency-free Prometheus exporter. An HTTP middleware records request
// counts + durations in-process; `renderMetrics()` emits the text exposition
// format scraped at `GET /metrics`. Per-process counters (reset on restart) —
// the scraper aggregates across instances. For richer/cross-restart metrics,
// swap in `prom-client` or an OTel exporter without changing call sites.

const DURATION_BUCKETS = [0.05, 0.1, 0.25, 0.5, 1, 2, 5] // seconds

const requestCounts = new Map<string, number>() // `${method}|${status}` -> count
const bucketCounts = DURATION_BUCKETS.map(() => 0)
let durationSum = 0
let durationCount = 0

/** Record one finished HTTP request. */
export function recordRequest (method: string, status: number, durationSeconds: number): void {
    const key = `${method}|${status}`
    requestCounts.set(key, (requestCounts.get(key) ?? 0) + 1)

    durationCount += 1
    durationSum += durationSeconds
    for (let i = 0; i < DURATION_BUCKETS.length; i++) {
        if (durationSeconds <= DURATION_BUCKETS[i]) bucketCounts[i] += 1
    }
}

/** Render the Prometheus text exposition format (content-type text/plain; version=0.0.4). */
export function renderMetrics (): string {
    const mem = process.memoryUsage()
    const lines: string[] = [
        '# HELP process_resident_memory_bytes Resident set size in bytes.',
        '# TYPE process_resident_memory_bytes gauge',
        `process_resident_memory_bytes ${mem.rss}`,
        '# HELP process_uptime_seconds Process uptime in seconds.',
        '# TYPE process_uptime_seconds gauge',
        `process_uptime_seconds ${process.uptime()}`,
        '# HELP http_requests_total Total HTTP requests by method and status.',
        '# TYPE http_requests_total counter',
    ]

    for (const [key, count] of requestCounts) {
        const [method, status] = key.split('|')
        lines.push(`http_requests_total{method="${method}",status="${status}"} ${count}`)
    }

    lines.push(
        '# HELP http_request_duration_seconds HTTP request latency.',
        '# TYPE http_request_duration_seconds histogram',
    )
    for (let i = 0; i < DURATION_BUCKETS.length; i++) {
        lines.push(`http_request_duration_seconds_bucket{le="${DURATION_BUCKETS[i]}"} ${bucketCounts[i]}`)
    }
    lines.push(
        `http_request_duration_seconds_bucket{le="+Inf"} ${durationCount}`,
        `http_request_duration_seconds_sum ${durationSum}`,
        `http_request_duration_seconds_count ${durationCount}`,
    )

    return lines.join('\n') + '\n'
}
