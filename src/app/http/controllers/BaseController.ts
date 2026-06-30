import { RulesForData, Validator } from 'kanun'

import { Controller } from 'clear-router'
import { HttpContext } from 'clear-router/types/express'
import type { TailorProfile } from '@app/models/TailorProfile'
import { tailorProfileFor } from '@app/support/active-profile'

export class BaseController extends Controller<HttpContext> {
  /** The active session profile id from the `X-Itta-Profile` header (Phase 15A), or null. */
  protected activeProfileId (): string | null {
    return (this.ctx.req as { activeProfileId?: string }).activeProfileId ?? null
  }

  /** The acting user's tailor profile, honouring the active-profile header (Phase 15). */
  protected async activeTailorProfile (): Promise<TailorProfile | null> {
    return tailorProfileFor(this.ctx.req.user!.id, this.activeProfileId())
  }

  /** True when the active profile is one the user manages via a grant, not owns (Phase 15D). */
  protected activeProfileManaged (): boolean {
    return Boolean((this.ctx.req as { activeProfileManaged?: boolean }).activeProfileManaged)
  }

  /** The scope (permissions) of the active managed-profile grant; empty for owned profiles. */
  protected activeProfileScope (): string[] {
    return (this.ctx.req as { activeProfileScope?: string[] }).activeProfileScope ?? []
  }

  /** Whether the active managed grant confers a given permission (owned profiles bypass this). */
  protected activeProfileScopeAllows (permission: string): boolean {
    return this.activeProfileScope().includes(permission)
  }

  async validate<D extends Record<string, any>, R extends RulesForData<D>> (
    rules: R,
    camelizeKeys = false
  ) {
    const data = await Validator.make(this.body, rules).validate()

    if (camelizeKeys) {
      return Object.keys(data).reduce((result, key) => {
        result[str(key).camel().toString()] = data[key as never]

        return result
      }, {} as Record<string, any>) as { [K in keyof R]: any }
    }

    return data as { [K in keyof R]: any }
  }
}
