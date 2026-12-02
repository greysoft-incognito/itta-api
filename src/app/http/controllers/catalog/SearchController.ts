import {
  AudienceGender,
  SEARCH_TYPES,
  SearchType,
  SiteSearch,
} from 'src/app/support/search/SiteSearch'
import { RequestException, resolvePagination } from '@arkstack/common'

import { BaseController } from '@controllers/BaseController'
import { GenericResource } from 'resora'

/**
 * SearchController
 *
 * `GET /search?q=` — one public search across accounts and content, grouped by
 * type. `types` narrows it to some groups (comma separated); `page` and
 * `perPage` page every requested group alike.
 */
export default class SearchController extends BaseController {
  async index() {
    const term = String(this.query.q ?? '').trim()

    if (!term) throw new RequestException('Enter something to search for', 422)

    if (term.length > 100)
      throw new RequestException('Search terms are limited to 100 characters', 422)

    const types = this.types()
    const { page, perPage } = resolvePagination(this.query, {
      perPage: types.length > 1 ? 6 : 20,
      maxPerPage: types.length > 1 ? 20 : 50,
    })

    const results = await new SiteSearch({
      term,
      types,
      page,
      perPage,
      viewerId: this.ctx.req.user?.id,
      gender: this.gender(),
    }).run()

    return new GenericResource(results).additional({
      status: 'success',
      message: 'OK',
      code: 200,
      query: term,
    })
  }

  /** The requested result types, or every type when none (or none valid) are named. */
  private types(): SearchType[] {
    const requested = String(this.query.types ?? '')
      .split(',')
      .map((type) => type.trim())
      .filter((type): type is SearchType => SEARCH_TYPES.includes(type as SearchType))

    return requested.length ? [...new Set(requested)] : [...SEARCH_TYPES]
  }

  private gender(): AudienceGender | undefined {
    const gender = String(this.query.gender ?? '')

    return gender === 'female' || gender === 'male' ? gender : undefined
  }
}
