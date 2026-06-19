import { AdminAuditLog } from '@app/models/AdminAuditLog'

interface AuditCtx {
    req: { user?: { id: string } | null, adminPermission?: string }
}

interface AdminActionInput {
    /** Stable action label, e.g. `support.update`, `refund.issue`, `dispute.resolve`. */
    action: string
    targetType?: string | null
    targetId?: string | null
    /** Free-form detail (before/after, amounts, status changes). */
    meta?: Record<string, unknown> | null
}

/**
 * Record one mutating admin action to the audit trail. Reads the acting admin and
 * the granting permission off the request (the latter stashed by
 * `requirePermission`). Call it after the action's domain write commits.
 */
export async function recordAdminAction (ctx: AuditCtx, input: AdminActionInput): Promise<void> {
    await new AdminAuditLog().fill({
        adminId: ctx.req.user?.id ?? null,
        permission: ctx.req.adminPermission ?? null,
        action: input.action,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        meta: input.meta ?? null,
    }).save()
}
