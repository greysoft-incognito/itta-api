# Profile Ownership Contract

## Canonical ownership

| Data                                                                     | Owner                     | Client writable                                                   |
| ------------------------------------------------------------------------ | ------------------------- | ----------------------------------------------------------------- |
| Name, email, phone, role, verification                                   | `users`                   | Name through `/me/profile`; account endpoints own contact changes |
| Avatar, location, gender                                                 | role profile              | Yes, subject to role validation and the media contract            |
| Specialisms, bio, starting price                                         | creator profile           | Creator only                                                      |
| Onboarding completion                                                    | role profile              | May transition from incomplete to complete                        |
| Rating, review count, completed jobs, turnaround, reliability, followers | server aggregates         | No                                                                |
| Online presence                                                          | realtime presence service | No; never persisted on a profile                                  |
| Catalogs                                                                 | catalog relationship      | No profile embedding by default                                   |
| Plus/Pro status                                                          | entitlement records       | No                                                                |

Each user owns exactly one profile matching their immutable role. Registration creates
the user and profile in one transaction. Profiles cannot be created or deleted through
profile endpoints.

## Endpoints

- `GET /api/me/profile`: authenticated private profile.
- `PUT /api/me/profile`: role-aware profile and display-name update.
- `GET /api/clients/:client`: public client profile.
- `GET /api/creators`: paginated public creator profiles.
- `GET /api/creators/:creator`: public creator profile.

## Server-Owned Aggregates

Profile mutations reject aggregate fields. Aggregate defaults and sources are:

| Field               | Default | Source                            |
| ------------------- | ------: | --------------------------------- |
| `rating`            |     `0` | Published review events           |
| `reviewCount`       |     `0` | Published review events           |
| `completedJobs`     |     `0` | Jobs transitioning to `completed` |
| `avgTurnaroundDays` |     `0` | Completed job durations           |
| `reliabilityScore`  |   `100` | Job deadline and dispute outcomes |
| `followerCount`     |     `0` | Follow and unfollow events        |

Until the review, follow, and dispute phases introduce their source records, those
aggregates remain at their documented defaults. Job-backed aggregates are refreshed
from persisted completed jobs.

## Media, Entitlements, and Fashion IDs

- `POST /api/me/avatar` accepts one JPEG, PNG, or WebP file up to 5 MB.
- `DELETE /api/me/avatar` detaches and deletes the authenticated user's avatar.
- `GET /api/me/entitlements` returns authoritative plan records and active state.
- `GET /api/fashion-id/:fashionId` resolves canonical, case-insensitive Fashion IDs.

Profiles store an owned media reference, never an arbitrary avatar URL. Subscription
flags are derived from active entitlement dates and revocation state.

Private resources include canonical email and onboarding state. Public resources use
explicit allowlists and never expose email, user IDs, onboarding state, or other private
account attributes.
