import { Resource } from 'resora'

/** A role with the permission keys it bundles (eager-load `permissions`). */
export default class RoleResource extends Resource {
  data() {
    const permissions =
      (
        this.resource.getAttribute('permissions') as {
          all?: () => { getAttribute(k: string): unknown }[]
        } | null
      )?.all?.() ?? []

    return {
      id: this.id,
      key: this.key,
      description: this.description ?? null,
      permissions: permissions.map((p) => p.getAttribute('key')),
      userCount: Number(this.resource.getAttribute('userCount') ?? 0),
    }
  }
}
