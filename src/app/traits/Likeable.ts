import { Like } from 'src/app/models/Like'
import { Model } from '@arkstack/database'
import { MorphManyRelation } from 'arkormx/relationship'
import { QueryBuilder } from 'arkormx'
import { User } from 'src/app/models/User'
import { stripComputedAttributes } from 'src/app/support/computed-attributes'
import { trait } from '@arkstack/common/utils'

export const Likeable = trait(
  (Mdl: typeof Model) =>
    class Likeable extends Mdl {
      protected static override boot(): void {
        this.addGlobalScope('has-stats', (query) => {
          // Per-user like stats only apply within an HTTP request; outside one
          // (seeders, jobs, tests) there is no request context to read.
          const user = typeof request === 'function' ? (request()?.user as User) : undefined

          if (!user?.id) return
          query
            .withCount({ likes: (q) => q.where({ userId: user?.id }) })
            .withExists({ 'likes as liked': (q) => q.where({ userId: user?.id }) })
        })

        // likesCount/liked are per-request computed, not columns — never persist them.
        this.saving((model: Model) => stripComputedAttributes(model, ['likesCount', 'liked']))
      }

      public scopeWithStats(query: QueryBuilder<User>, user: Partial<User> | string) {
        const userId = typeof user === 'string' ? user : user?.id

        if (!userId) return

        return query
          .withCount({ likes: (q) => q.where({ userId }) })
          .withExists({ 'likes as liked': (q) => q.where({ userId }) })
      }

      /**
       * Get likes for this model.
       */
      public likes(): MorphManyRelation<this, Like> {
        return this.morphMany(Like, 'likeable')
      }

      public async likesCount(): Promise<number> {
        return this.likes().count()
      }

      public async isLikedByUser(user: Partial<User> | string): Promise<boolean> {
        const userId = typeof user === 'string' ? user : user?.id

        if (!userId) return false

        return this.likes().where({ userId }).exists()
      }

      public async like(user: Partial<User> | string): Promise<void> {
        const userId = typeof user === 'string' ? user : user?.id

        if (!userId) return

        const existingLike = await this.likes().where({ userId }).first()

        if (!existingLike) {
          await this.likes().updateOrCreate({ userId }, { userId })
        }
      }

      public async unlike(user: Partial<User> | string): Promise<void> {
        const userId = typeof user === 'string' ? user : user?.id

        if (!userId) return

        const existingLike = await this.likes().where({ userId }).first()

        if (existingLike) {
          await existingLike.delete()
        }
      }

      public async toggleLike(user: Partial<User> | string): Promise<void> {
        const userId = typeof user === 'string' ? user : user?.id

        if (!userId) return

        const existingLike = await this.likes().where({ userId }).first()

        if (existingLike) await existingLike.delete()
        else await this.likes().create({ userId })
      }

      public user() {
        return this.belongsTo(User, 'userId', 'id')
      }
    },
)
