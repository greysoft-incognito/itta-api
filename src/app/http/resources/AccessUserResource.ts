import { Resource } from 'resora'

type Related = { getAttribute(key: string): unknown }

function related(value: unknown): Related[] {
  return (value as { all?: () => Related[] } | null)?.all?.() ?? []
}

/** A user with admin access: their role keys and per-user permission overrides. */
export default class AccessUserResource extends Resource {
  data() {
    const overrides = related(this.resource.getAttribute('permissionOverrides'))

    return {
      id: this.id,
      name: this.resource.getAttribute('name'),
      email: this.email,
      legacyAdmin: this.role === 'admin',
      roles: related(this.resource.getAttribute('roles')).map((r) => r.getAttribute('key')),
      overrides: overrides
        .map((o) => ({
          key: (o.getAttribute('permission') as Related | null)?.getAttribute('key'),
          effect: o.getAttribute('effect'),
        }))
        .filter((o) => o.key),
    }
  }
}
