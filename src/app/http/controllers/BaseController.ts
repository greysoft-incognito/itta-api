import { RulesForData, Validator } from 'kanun'

import { Controller } from 'clear-router'
import { HttpContext } from 'clear-router/types/express'
import type { TailorProfile } from '@app/models/TailorProfile'
import type { UserRole } from 'src/app/support/roles'
import { tailorProfileFor } from '@app/support/active-profile'
import { KycRequiredException } from 'src/app/support/kyc/KycRequiredException'
import { RequestScope } from 'src/app/http/RequestScope'
import { User } from '@app/models/User'
import { actingProfile, profileKycTier } from 'src/app/support/kyc/tier'

/** Request bindings the router writes onto the shared controller instance. */
const REQUEST_BINDINGS = ['ctx', 'body', 'query', 'params', 'clearRequest'] as const

export class BaseController extends Controller<HttpContext> {
  /**
   * The router builds one instance per route and rebinds it on every request, so
   * the request bindings are kept per request instead of on the instance.
   */
  constructor() {
    super()

    const fallback: Record<string, unknown> = {}

    for (const key of REQUEST_BINDINGS) {
      delete (this as Record<string, unknown>)[key]
      Object.defineProperty(this, key, {
        configurable: true,
        enumerable: true,
        get: () => (RequestScope.stateOf(this) ?? fallback)[key],
        set: (value: unknown) => {
          ;(RequestScope.stateOf(this) ?? fallback)[key] = value
        },
      })
    }
  }

  /** The active session profile id from the `X-Itta-Profile` header (Phase 15A), or null. */
  protected activeProfileId(): string | null {
    return (this.ctx.req as { activeProfileId?: string }).activeProfileId ?? null
  }

  /**
   * The role of the active session profile (Phase 15A): the `X-Itta-Profile`
   * header's profile role when present, else the user's default role. Controllers
   * scope per-profile activity (orders, notifications) on this, so a person who
   * holds several profiles sees only the active one's side.
   */
  protected activeRole(): UserRole {
    const req = this.ctx.req as { activeProfileRole?: UserRole }

    return req.activeProfileRole ?? (this.ctx.req.user!.role as UserRole)
  }

  /** The acting user's tailor profile, honouring the active-profile header (Phase 15). */
  protected async activeTailorProfile(): Promise<TailorProfile | null> {
    return tailorProfileFor(this.ctx.req.user!.id, this.activeProfileId())
  }

  /** True when the active profile is one the user manages via a grant, not owns (Phase 15D). */
  protected activeProfileManaged(): boolean {
    return Boolean((this.ctx.req as { activeProfileManaged?: boolean }).activeProfileManaged)
  }

  /** The scope (permissions) of the active managed-profile grant; empty for owned profiles. */
  protected activeProfileScope(): string[] {
    return (this.ctx.req as { activeProfileScope?: string[] }).activeProfileScope ?? []
  }

  /** Whether the active managed grant confers a given permission (owned profiles bypass this). */
  protected activeProfileScopeAllows(permission: string): boolean {
    return this.activeProfileScope().includes(permission)
  }

  /**
   * Require the acting profile (the active-profile header's, owned or managed) to
   * hold at least this KYC tier. The app checks first and offers verification;
   * this keeps an API call from skipping it.
   */
  protected async assertKycTier(tier: 1 | 2, message: string): Promise<void> {
    const user = await User.query().findOrFail(this.ctx.req.user!.id)
    const profile = await actingProfile(user, this.activeProfileId())

    if (!profile || (await profileKycTier(profile)) < tier)
      throw new KycRequiredException(message, tier)
  }

  async validate<D extends Record<string, any>, R extends RulesForData<D>>(
    rules: R,
    camelizeKeys = false,
  ) {
    const data = await Validator.make(this.body, rules).validate()

    if (camelizeKeys) {
      return Object.keys(data).reduce(
        (result, key) => {
          result[str(key).camel().toString()] = data[key as never]

          return result
        },
        {} as Record<string, any>,
      ) as { [K in keyof R]: any }
    }

    return data as { [K in keyof R]: any }
  }
}
