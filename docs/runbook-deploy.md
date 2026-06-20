# Deployment Runbook (P12E)

Operational procedures for releasing `itta-api` to staging/production. These are
the deploy-time gates from the roadmap (P12E). Run the whole sequence against
**staging** before any production release.

> Migrations are ArkORMX/Prisma classes under `src/database/migrations`. The app
> connects via `DATABASE_URL`. Console commands run from the built output
> (`ark build` first; `npm run serve` builds before starting).

## 1. Backup (before any migration)

```sh
# Point at the target database; never run a fresh deploy without a current dump.
pg_dump "$DATABASE_URL" --format=custom --file="backup-$(date +%Y%m%d-%H%M%S).dump"
```

Verify the dump is non-empty and restorable into a scratch database:

```sh
createdb itta_restore_check
pg_restore --no-owner --dbname=itta_restore_check backup-*.dump
psql itta_restore_check -c "SELECT count(*) FROM users;"   # sanity check
dropdb itta_restore_check
```

## 2. Build (clear the stale Arkstack build dir first)

Every `ark` command — including `ark build` — boots the app from `.arkstack/build/`
(gitignored) *before* doing anything. The build regenerates that dir but does **not
clear** it first, so stale entries from a previous code shape can survive. If they
reference a moved/renamed/added module, the pre-build boot fails with
`Cannot find module '.arkstack/build/app/.../X'` and the build can't self-heal
(it wedged booting the stale cache).

**Always clear it on a deploy that changed `src/`:**

```sh
rm -rf .arkstack/build
pnpm build
```

(A fresh `pnpm install` also regenerates it, but the reliable step is removing the
stale dir.)

## 3. Migration verification

```sh
ark migrate:history           # inspect tracked migration state
ark migrate --all --deploy    # apply pending migrations (deploy = no dev prompts)
ark migrate:history           # confirm all applied
```

Smoke the schema after applying:

```sh
psql "$DATABASE_URL" -c "\dt"                                  # tables present
psql "$DATABASE_URL" -c "SELECT 1 FROM gamification_profiles LIMIT 1;"
```

## 4. Rollback

If a migration is bad, roll back the last batch and restore if needed:

```sh
ark migrate:rollback          # revert the most recent migration class(es)
ark migrate:history           # confirm reverted
```

If the rollback can't cleanly reverse data changes, restore from the dump taken
in step 1:

```sh
# DESTRUCTIVE — restores the whole database to the pre-deploy snapshot.
dropdb <db> && createdb <db>
pg_restore --no-owner --dbname="<db>" backup-<timestamp>.dump
```

After any rollback, redeploy the previous app build so code and schema match.

## 5. Backup/restore rehearsal (staging)

Once per release, prove the full path on staging: take a dump → drop/recreate a
copy → restore → boot the app against the copy → hit `/ready` (checks DB
connectivity) and run the acceptance checklist (`docs/acceptance-checklist.md`).

```sh
curl -fsS http://localhost:<port>/api/ready   # {"status":"ready"} on success
```

## 6. Observability (wire before production)

The Phase 0 foundation is in place: correlation IDs + request context
(`app/http/middlewares/RequestContext.ts`), structured error logging, and
`/health` + `/ready` endpoints. Wire these signals into the monitoring/alerting
stack and alert on:

- Request latency (p50/p95/p99) and error rate per route — scrape `GET /metrics`
  (see below) or ship access logs.
- `/ready` failures (DB connectivity) — liveness/readiness probes.
- Scheduled-job failures — `ark maintenance:run` exits non-zero on any sweep
  failure; alert on the cron/timer exit status (see README → Scheduling).
- Payment webhook + domain-event failures — already structured-logged; route the
  error log stream to the alerting stack and alert on the relevant codes.

## 7. Staging cutover

1. Seed staging with mocks disabled (production-like data).
2. Set `ADMIN_HOST` so `/admin/*` resolves only on the admin host.
3. Run the role-by-role acceptance checklist (`docs/acceptance-checklist.md`).
4. Run the load test (`loadtest/README.md`) and confirm latency/error budgets.
5. Sign off, then promote the same build to production.
