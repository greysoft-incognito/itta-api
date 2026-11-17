import { RequestException, perPage } from '@arkstack/common'

import { BaseController } from '@controllers/BaseController'
import { CuratorSubmission } from '@app/models/CuratorSubmission'
import { DiasporaTags } from 'src/app/support/diaspora'
import CuratorSubmissionCollection from '../../resources/CuratorSubmissionCollection'
import CuratorSubmissionResource from '../../resources/CuratorSubmissionResource'
import { FashionDesigner } from '@app/models/FashionDesigner'

const EDITABLE = [
  'title',
  'images',
  'category',
  'subCategory',
  'designerId',
  'designerName',
  'targetGender',
  'notes',
] as const

/**
 * Curator/SubmissionController
 *
 * A curator's design-submission queue (Phase 15). All scoped to the acting
 * curator (`curatorUserId`); curator-gated by {@link requireCurator}. Submissions
 * are created `pending`; editing/withdrawing is allowed until approved, and
 * editing a rejected submission sends it back to `pending`.
 */
export default class CuratorSubmissionController extends BaseController {
  /** GET /me/curator/stats — dashboard counters. */
  async stats() {
    const rows = (
      await CuratorSubmission.query().where({ curatorUserId: this.userId() }).get()
    ).all()
    const count = (status: string) => rows.filter((r) => r.getAttribute('status') === status).length

    return {
      status: 'success',
      message: 'OK',
      code: 200,
      data: {
        pending: count('pending'),
        approved: count('approved'),
        rejected: count('rejected'),
        totalSubmissions: rows.length,
      },
    }
  }

  /** GET /me/curator/submissions?status= — the curator's queue, newest first. */
  async index() {
    const status = this.query.status ? String(this.query.status) : null
    const paginator = await CuratorSubmission.query()
      .where({ curatorUserId: this.userId() })
      .when(status, (q, s) => q.where({ status: s }))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new CuratorSubmissionCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /me/curator/submissions/:submission — a single owned submission. */
  async show() {
    return new CuratorSubmissionResource(await this.find()).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** POST /me/curator/submissions — queue a new design for moderation. */
  async store() {
    const data = await this.validateSubmission(true)
    const submission = await new CuratorSubmission()
      .fill({
        curatorUserId: this.userId(),
        title: String(data.title),
        images: (data.images ?? []) as string[],
        category: String(data.category),
        subCategory: (data.subCategory as string) ?? null,
        designerId: (data.designerId as string) ?? null,
        designerName: await this.resolveDesignerName(data),
        targetGender: (data.targetGender as string) ?? null,
        ...(DiasporaTags.resolve(this.body) ?? { diaspora: false, season: null }),
        notes: (data.notes as string) ?? null,
        status: 'pending',
      })
      .save()

    return new CuratorSubmissionResource(submission)
      .additional({
        status: 'success',
        message: 'Submission queued',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /** PATCH /me/curator/submissions/:submission — edit, resubmitting a rejected one. */
  async update() {
    const submission = await this.find()

    if (!submission.isRevisable()) {
      throw new RequestException('Approved submissions can no longer be edited', 422)
    }

    const data = await this.validateSubmission(false)
    const patch: Record<string, unknown> = {}

    for (const field of EDITABLE) {
      if (field in this.body) patch[field] = (data as Record<string, unknown>)[field] ?? null
    }
    if ('designerId' in this.body || 'designerName' in this.body) {
      patch.designerName = await this.resolveDesignerName(data, submission)
    }
    Object.assign(patch, DiasporaTags.resolve(this.body, submission))
    const resubmitted = submission.getAttribute('status') === 'rejected'

    await submission.fill(patch).resubmit().save()

    return new CuratorSubmissionResource(submission).additional({
      status: 'success',
      message: resubmitted ? 'Submission resubmitted for review' : 'Submission updated',
      code: 200,
    })
  }

  /** DELETE /me/curator/submissions/:submission — withdraw an unapproved submission. */
  async destroy() {
    const submission = await this.find()

    if (!submission.isRevisable()) {
      throw new RequestException('Approved submissions can no longer be withdrawn', 422)
    }
    await submission.delete()

    return { status: 'success', message: 'Submission withdrawn', code: 200, data: { ok: true } }
  }

  private async find(): Promise<CuratorSubmission> {
    const submission = await CuratorSubmission.query()
      .where({ id: String(this.params.submission), curatorUserId: this.userId() })
      .first()

    if (!submission) throw new RequestException('Submission not found', 404)

    return submission
  }

  private validateSubmission(required: boolean) {
    const need = (rules: string[]) => (required ? ['required', ...rules] : ['nullable', ...rules])

    return this.validate({
      title: need(['string']),
      images: need(['array']),
      category: need(['string']),
      designerName: need(['string']),
      subCategory: ['nullable', 'string'],
      designerId: ['nullable', 'string'],
      targetGender: ['nullable', 'string', 'in:female,male,unisex'],
      notes: ['nullable', 'string'],
      ...DiasporaTags.rules,
    })
  }

  /** Prefer the canonical name of a referenced designer; else the inline name. */
  private async resolveDesignerName(
    data: Record<string, unknown>,
    fallback?: CuratorSubmission,
  ): Promise<string> {
    if (data.designerId) {
      const designer = await FashionDesigner.query()
        .where({ id: String(data.designerId) })
        .first()

      if (designer) return designer.getAttribute('name') as string
    }

    return (data.designerName as string) ?? (fallback?.getAttribute('designerName') as string) ?? ''
  }

  private userId(): string {
    return this.ctx.req.user!.id
  }
}
