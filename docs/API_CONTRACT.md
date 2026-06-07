# Itta API Contract

## Scope

This contract defines the Phase 0 API boundary. Domain resources will be expanded in
later roadmap phases, but authentication, errors, ownership, naming, and envelopes must
follow these rules now.

## Vocabulary

- User roles are `client` and `creator`.
- Any other stored or submitted role is rejected.
- JSON fields use camel case.
- Timestamps use ISO 8601.
- Resource IDs are UUID strings unless a resource explicitly documents another format.

## Success Envelope

```json
{
  "data": {},
  "message": "OK",
  "meta": {}
}
```

`message` and `meta` are optional. Collection pagination belongs in `meta`.

Resource fields are explicit allowlists rather than raw model serialization. Current
Phase 0 field lists are stored in `itta/src/contracts/api/phase-0.json` and validated by
the API test suite.

Serialization rules:

- timestamps are ISO 8601 strings, or `null` when absent;
- optional scalar fields are present with `null` rather than omitted;
- JSON arrays and objects are returned as parsed JSON values, never encoded strings;
- boolean fields are JSON booleans;
- internal model attributes not listed by the resource are not returned.

## Error Envelope

```json
{
  "status": "error",
  "code": 422,
  "message": "The given data was invalid.",
  "errors": {
    "email": ["The email field is required."]
  }
}
```

The stable status meanings are:

- `401`: missing, invalid, or expired authentication;
- `403`: authenticated but not allowed to access the resource;
- `404`: route or resource not found;
- `409`: valid request conflicts with current resource state;
- `422`: validation failure;
- `429`: rate limit exceeded.

Every response includes an `x-request-id` header. A valid incoming `x-request-id` is
preserved to support tracing across services.

## Authentication

### Register

`POST /api/auth/register`

```json
{
  "name": "Amina Okoye",
  "email": "amina@example.com",
  "password": "password123",
  "password_confirmation": "password123",
  "role": "client"
}
```

### Login

`POST /api/auth/login`

```json
{
  "email": "amina@example.com",
  "password": "password123"
}
```

Successful registration, login, and completed 2FA login return:

```json
{
  "data": {
    "id": "uuid",
    "name": "Amina Okoye",
    "firstName": "Amina",
    "lastName": "Okoye",
    "email": "amina@example.com",
    "phone": null,
    "role": "client",
    "emailVerifiedAt": null,
    "phoneVerifiedAt": null,
    "createdAt": "2026-06-06T00:00:00.000Z",
    "updatedAt": "2026-06-06T00:00:00.000Z"
  },
  "token": "bearer-token",
  "role": "client",
  "profile": {
    "id": "uuid",
    "userId": "uuid",
    "role": "client",
    "name": "Amina Okoye",
    "email": "amina@example.com",
    "avatarUrl": null,
    "location": null,
    "gender": null,
    "followerCount": 0,
    "onboardingCompleted": false,
    "onboardingCompletedAt": null,
    "createdAt": "2026-06-06T00:00:00.000Z",
    "updatedAt": "2026-06-06T00:00:00.000Z"
  },
  "message": "You have successfully logged in"
}
```

### Current User

`GET /api/auth/me` requires a bearer token and returns the authenticated user as `data`,
with `role` and the private role-appropriate `profile` as top-level response additions.
Bearer tokens are not echoed by read endpoints.

## Authorization

- Public reads: creator profiles, designs, and fabrics.
- Authenticated client-owned resources: client profile, measurements, and requests.
- Authenticated creator-owned mutations: creator profile, designs, and fabrics.
- Participant reads: bids and jobs.
- User-owned reads: activities and notifications.
- Activities and notification content are server-generated. Clients may only change
  notification read state or delete their own notification.
- Direct user CRUD and arbitrary job/bid mutation routes are not public API.

Ownership and participant identity are derived from the bearer token. Mutation payloads
must not contain trusted owner IDs or server-derived rating, verification, subscriber,
counter, or aggregate fields.

## Operational Endpoints

- `GET /api/health`: process liveness; does not query dependencies.
- `GET /api/ready`: readiness; succeeds only when the database is reachable.
