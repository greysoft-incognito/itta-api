import { Model } from '@arkstack/database'
import { MorphManyRelation } from 'arkormx/relationship'
import { User } from 'src/app/models/User'
import { View } from 'src/app/models/View'
import { stripComputedAttributes } from 'src/app/support/computed-attributes'
import { trait } from '@arkstack/common/utils'

/**
 * Viewable
 *
 * Owns everything about view tracking for a model: the polymorphic `views`
 * relation, recording a view, and the server-computed `viewCount`. The count is
 * a read-only aggregate derived from the `views` table at query time (never a
 * stored column), so it can't drift — mirroring how Reviewable derives
 * `reviewCount`. The morph type is the model's class name (e.g. "Design"),
 * matching how `View` stores `viewable_type`.
 */
export const Viewable = trait(
  (Base: typeof Model) =>
    class Viewable extends Base {
      protected static override boot(): void {
        this.addGlobalScope('view-stats', (query) => {
          query.withCount('views as viewCount')
        })

        // viewCount is query-computed, not a column — never persist it.
        this.saving((model: Model) => stripComputedAttributes(model, ['viewCount']))
      }

      /**
       * View events recorded against this model.
       */
      public views(): MorphManyRelation<this, View> {
        return this.morphMany(View, 'viewable')
      }

      /**
       * Total views. Prefer the query-computed `viewCount` when it's already been
       * loaded; fall back to a fresh count.
       */
      public async viewsCount(): Promise<number> {
        return this.views().count()
      }

      /**
       * Record a view event. Pass the viewer (or `null` for an anonymous view) —
       * always pass the argument explicitly. One row per call (repeat views by the
       * same user accumulate).
       *
       * The zero-arg guard is deliberate: arkormx probes every accessed method by
       * calling it with no args (see `resolveAttributeMutator`) to detect computed
       * attribute accessors. Without the guard that probe would fire this insert on
       * every `.recordView` property access. Callers always pass one argument, so
       * `arguments.length === 0` uniquely identifies the probe.
       *
       * The row is also built directly rather than via `this.views().create(...)`:
       * inserting through the relation re-enters this model's `withCount('views')`
       * global scope. Building `View` explicitly (same morph type the relation
       * uses — the model's class name) sidesteps that.
       */
      public async recordView(user: Partial<User> | string | null): Promise<View | null> {
        if (arguments.length === 0) return null

        const userId = typeof user === 'string' ? user : (user?.id ?? null)

        return new View()
          .fill({
            userId,
            viewableType: (this.constructor as typeof Model).name,
            viewableId: this.getAttribute('id') as string,
          })
          .save() as Promise<View>
      }
    },
)
