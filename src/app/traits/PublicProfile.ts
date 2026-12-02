import { Model, QueryBuilder } from 'arkormx'

import { trait } from '@arkstack/common/utils'

/** A `%term%` pattern for ILIKE, with the term's own wildcards escaped. */
function containsPattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, '\\$&')}%`
}

/**
 * A where group matching profiles whose owner's name, or one of the given
 * profile columns, matches the term.
 *
 * @param term
 * @param columns
 */
export function profileMatch(term: string, columns: string[] = []): [string, unknown[]] {
  const ownColumns = columns.map((column) => ` or "${column}" ILIKE ?`).join('')

  return [
    `("user_id" in (
      select "id" from "users"
      where to_tsvector('simple', coalesce("first_name", '') || ' ' || coalesce("last_name", ''))
        @@ plainto_tsquery('simple', ?)
    )${ownColumns})`,
    [term, ...columns.map(() => containsPattern(term))],
  ]
}

/**
 * PublicProfile
 *
 * Who an account profile anyone can look up (client, tailor, seller) is shown
 * to. The profile table needs `id` and `user_id` columns.
 */
export const PublicProfile = trait(
  (Base: typeof Model) =>
    class PublicProfile extends Base {
      /**
       * Profiles of active accounts the viewer may see: a followers-only profile
       * shows only to its followers.
       *
       * @param query
       * @param viewerId
       */
      public scopePubliclyVisible(query: QueryBuilder<this>, viewerId?: string) {
        query.whereRaw(`"user_id" in (select "id" from "users" where "suspended_at" is null)`)
        query.whereRaw(
          `("user_id" not in (
            select "user_id" from "user_preferences" where "profile_visibility" = 'followers'
          ) or "id"::text in (
            select "followable_id"::text from "follows" where "follower_id"::text = ?
          ))`,
          [viewerId ?? ''],
        )

        return query
      }
    },
)
