# Partner Measurement API (v1)

Lets a partner shop (for example a retailer) size a user from their Itta measurements once the user links the shop. Partners never see more than the user agreed to share.

## Scopes

| Scope          | What the partner gets                                                                   |
| -------------- | --------------------------------------------------------------------------------------- |
| `sizes`        | Standard sizes on Itta's generic charts, and fits against the partner's own size charts |
| `measurements` | Raw zone values in cm with estimate flags (for made-to-measure shops)                   |

A grant holds the scopes the user chose, capped by the partner's `allowedScopes`.

## Linking

1. The user creates a code in the app: `POST /api/measurements/link-codes` with `{ "scopes": ["sizes"], "measurementId"?: "<profile id>" }`. Without `measurementId` the partner always reads the user's default profile. The code (`ITM-XXXX-XXXX`) works once, for 15 minutes.
2. The user enters the code on the partner's site.
3. The partner's server redeems it:

```http
POST /api/partner/v1/links
Authorization: Basic base64(clientId:clientSecret)

{ "code": "ITM-7K4Q-2XWD", "externalRef": "partner-user-123" }
```

```json
{
  "data": {
    "grantId": "…",
    "accessToken": "itmg_…",
    "scopes": ["sizes"],
    "externalRef": "partner-user-123",
    "linkedAt": "…"
  }
}
```

The `accessToken` is shown once. Linking the same user again replaces the earlier grant.

## Per-user calls

Every per-user call sends the partner credentials and the user's grant token:

```http
Authorization: Basic base64(clientId:clientSecret)
X-Itta-Grant: itmg_…
```

| Method and path                         | Scope          | Notes                                                                                                |
| --------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------- |
| `GET /api/partner/v1/user/sizes`        | `sizes`        | Optional `categories=top,trousers,dress,skirt,shoe,hat` and `fit=womens\|mens`                       |
| `POST /api/partner/v1/user/fit`         | `sizes`        | Body: `{ category, unit?: "cm"\|"in", system?, rows: [{ label, ranges: { bust: [min, max], … } }] }` |
| `GET /api/partner/v1/user/measurements` | `measurements` | Zones grouped by body region, missing zones, estimated zones and their confidence                    |
| `DELETE /api/partner/v1/links/current`  | none           | The partner ends the link                                                                            |

A sizing result:

```json
{
  "category": "dress",
  "system": "UK",
  "size": "12",
  "alternates": ["10"],
  "confidence": "medium",
  "note": "Between 10 and 12: 12 for the best fit, 10 if you prefer it closer at the bust",
  "basis": { "zones": ["bust", "waist", "hip"], "missingZones": [], "estimatedZones": [] }
}
```

`confidence` is `high` when every driving zone was tape-measured and sits inside one row, `medium` when zones disagree, fall between rows or were estimated with high confidence, and `low` when a zone is missing, was a low-confidence estimate, or falls off the chart. `size` is null when none of the category's zones are measured.

Driving zones per category: top uses bust and waist, trousers and skirt use waist and hip, dress uses bust, waist and hip, shoe uses foot length, hat uses head circumference.

## Errors

| Status | Meaning                                                                                       |
| ------ | --------------------------------------------------------------------------------------------- |
| 401    | Bad partner credentials, or the grant token is missing, revoked or belongs to another partner |
| 403    | The partner is suspended, or the grant lacks the scope                                        |
| 404    | The user has no measurement profile                                                           |
| 422    | Invalid or expired code, unknown category or fit, or a malformed chart                        |

Partner routes are rate limited per IP: 600 requests a minute overall and 30 link redemptions a minute.

## User controls

- `GET /api/me/measurements/access` lists linked shops under `partners`, next to tailors on live orders.
- `DELETE /api/me/measurement-grants/:grant` disconnects a shop; its token stops working at once.

## Admin

Behind the `partners.manage` permission and recorded in the admin audit log:

| Method and path                               | Purpose                                                                                                        |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `GET /api/admin/partners`                     | List, optional `status`                                                                                        |
| `POST /api/admin/partners`                    | `{ name, slug, allowedScopes, contactEmail? }`; the response's `credentials` holds the only copy of the secret |
| `GET /api/admin/partners/:partner`            | One partner                                                                                                    |
| `PATCH /api/admin/partners/:partner`          | `name`, `allowedScopes`, `status` (`active`/`suspended`), `contactEmail`                                       |
| `POST /api/admin/partners/:partner/secret`    | Rotate the secret                                                                                              |
| `GET /api/admin/partners/:partner/access-log` | Paginated reads, optional `action`                                                                             |

## Retention

`ark maintenance:run --only=partners` (part of the hourly maintenance run) deletes expired link codes and access logs older than 180 days.
