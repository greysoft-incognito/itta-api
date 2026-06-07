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

Private resources include canonical email and onboarding state. Public resources use
explicit allowlists and never expose email, user IDs, onboarding state, or other private
account attributes.
