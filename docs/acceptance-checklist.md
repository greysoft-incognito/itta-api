# Staging Acceptance Checklist (P12E)

Run against seeded staging with mutable mocks disabled, before promoting a build
to production. Tick each item per role. "✓ verified" means observed working in
the staging UI/API, not just unit-tested.

## Pre-flight

- [ ] `/api/health` returns ok; `/api/ready` returns ready (DB reachable).
- [ ] Mocks/seeds disabled for production-like data; `ADMIN_HOST` set.
- [ ] Backup taken and restore rehearsed (`docs/runbook-deploy.md` §4).

## Client (buyer)

- [ ] Sign up, verify email, log in; session survives refresh + second device.
- [ ] Browse marketplace, search/filter, open a listing.
- [ ] Place a marketplace order; complete payment (Paystack sandbox).
- [ ] Track the order in **Purchases** — status, fulfilment timeline, and refund
      status/amount render.
- [ ] Open a sew request, message a creator, receive replies.
- [ ] Open a dispute on an order; see admin resolution + any refund.
- [ ] Earn coins (gamification) and spend on a sink; balance is consistent.

## Creator (seller)

- [ ] Log in; complete KYC to the tier required for payouts.
- [ ] Create/edit a listing; it appears in the marketplace.
- [ ] Receive an order; advance fulfilment; message the buyer.
- [ ] Bid on a sew request; chat in the bid thread.
- [ ] View payouts gated by KYC tier.

## Admin (operator) — on the admin host only

- [ ] `/admin/*` 404s on a non-admin host and on mobile viewports.
- [ ] Each surface renders only with the matching permission (role + per-user
      grant/deny override verified).
- [ ] Users: search by name/email, open detail (avatar, multi-account, associated
      content), suspend/reactivate/force-logout.
- [ ] Reports: triage queue + content takedown/restore.
- [ ] Support: triage + follow-up messaging thread.
- [ ] KYC: review queue, approve to tier / reject with reason.
- [ ] Refunds: reconciliation, issue refund, refund detail.
- [ ] Listings: oversight, unpublish/publish, listing detail (seller + orders).
- [ ] Disputes: queue + resolve (refund / no-action).
- [ ] Coin ledger: adjust + audit trail.
- [ ] Maintenance: run sweeps (UI) and via `ark maintenance:run`.
- [ ] Access: role CRUD + per-user role/permission assignment.
- [ ] Audit: every mutating admin action above is recorded (actor, permission,
      target).

## Cross-cutting

- [ ] Authorization enforced at route AND record level (no IDOR on detail routes).
- [ ] Two concurrent clients don't corrupt shared state (orders, coins, chat).
- [ ] Load test within latency/error budget (`loadtest/README.md`).
- [ ] Observability: latency/error/`/ready`/job-failure/webhook signals visible
      and alerting in the monitoring stack.
