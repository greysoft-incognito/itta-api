# Arkstack Express.js

Express.js app scaffolded with Toneflix's Arkstack.

Full framework documentations are available from [https://arkstack.toneflix.net](https://arkstack.toneflix.net/).

- Runtime interaction guide: [guide/express-runtime](https://arkstack.toneflix.net/guide/express-runtime)
- Getting started guide: [guide/getting-started](https://arkstack.toneflix.net/guide/getting-started)

## Developing

### Install dependencies

```sh
npm install
```

### Run migrations

```sh
npx ark migrate dev
```

### Start dev server

```sh
npm run dev
```

## Maintenance

All idempotent maintenance sweeps (the same jobs the admin dashboard triggers —
gamification boost/quest/tier upkeep, order reliability + overdue flags, account
exports/deletions/referral expiry, and unattached-media GC) run via one command:

```sh
ark maintenance:run                       # run every sweep
ark maintenance:run --only=orders,media   # run only the named sweeps
```

> Console commands are discovered from compiled output, so build first
> (`ark build`; `npm run serve` already builds before starting). The command exits
> non-zero if any selected sweep fails.

### Scheduling

There is no in-app scheduler — point an external scheduler at the command.

**crontab** (nightly at 03:00, from the project root, logging output):

```cron
0 3 * * * cd /srv/itta-api && /usr/bin/npx ark maintenance:run >> /var/log/itta-maintenance.log 2>&1
```

**systemd timer** (`itta-maintenance.service` + `itta-maintenance.timer`):

```ini
# itta-maintenance.service
[Service]
Type=oneshot
WorkingDirectory=/srv/itta-api
ExecStart=/usr/bin/npx ark maintenance:run

# itta-maintenance.timer
[Timer]
OnCalendar=*-*-* 03:00:00
Persistent=true

[Install]
WantedBy=timers.target
```

**PM2** (alongside `serve.config.json`) — a scheduled one-shot that doesn't stay
resident:

```js
{
  "name": "itta-maintenance",
  "script": "./node_modules/.bin/ark",
  "args": "maintenance:run",
  "autorestart": false,
  "cron_restart": "0 3 * * *"
}
```

## Operations & observability

- **Health/readiness:** `GET /api/health` (liveness), `GET /api/ready` (DB check).
- **Metrics:** `GET /api/metrics` exposes Prometheus text (request counts +
  latency histogram + process gauges) for the monitoring stack to scrape.
- **Deploy runbook** (backup, migration verify/rollback, restore rehearsal,
  staging cutover): [`docs/runbook-deploy.md`](docs/runbook-deploy.md).
- **Release acceptance** (role-by-role): [`docs/acceptance-checklist.md`](docs/acceptance-checklist.md).
- **Load tests** (k6, list/search/chat): [`loadtest/`](loadtest/README.md).
