import { ValidationException } from 'kanun'
import { randomBytes } from 'node:crypto'

interface TaggedModel {
  query(): any
}

/**
 * The unique stock code (`tag`) on fabrics and designs, such as `FAB-7KQ2M9XW4D`.
 * Labels like "Ankara" belong in `category` or `tags`, not here.
 */
export class CatalogTag {
  /** A fresh code with the given prefix. */
  static generate(prefix: string): string {
    return `${prefix}-${randomBytes(5).toString('hex').toUpperCase()}`
  }

  /**
   * Fail validation on `tag` when another record of the model already uses it,
   * instead of letting the unique index surface as a 500.
   */
  static async assertAvailable(model: TaggedModel, tag: unknown, ignoreId?: string): Promise<void> {
    if (tag == null || tag === '') return

    let query = model.query().where({ tag: String(tag) })

    if (ignoreId) query = query.whereNot({ id: ignoreId })

    if (await query.first()) {
      throw ValidationException.withMessages({ tag: ['This tag is already in use.'] })
    }
  }
}
