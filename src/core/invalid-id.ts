import type { NextFunction, Request, Response } from 'express'

/**
 * Malformed ids are "not found", not "server error" (BACKEND_TODO §8.ac).
 *
 * Every id in this schema is a uuid, so a non-uuid path segment does not simply
 * match no row — Postgres refuses to parse it and raises 22P02
 * (`invalid_text_representation`). That propagated as an unhandled error and the
 * framework rendered it 500, so any stale or mistyped link read to the user as
 * "Server error, please try again later", and the frontend's `isServerGap()`
 * could not tell a genuine outage from a bad id.
 *
 * A row whose id cannot even be represented cannot exist, so the honest answer
 * is 404. Doing it once here fixes every `show` route at the same time, rather
 * than guarding each of the ~46 lookup call sites separately.
 *
 * This re-throws rather than responding directly: `@arkstack/common`'s
 * ErrorHandler reads `statusCode` off the error (or its `cause`, which is where
 * the driver puts the pg error) and renders the standard payload shape, so
 * tagging the error keeps these responses identical in form to every other 404.
 */

/** Postgres: "invalid input syntax for type ..." */
const INVALID_TEXT_REPRESENTATION = '22P02'

/** The pg error carrying the SQLSTATE, wherever the driver wrapped it. */
function invalidTextError(error: unknown): { statusCode?: number; message?: string } | null {
  let current = error

  for (let depth = 0; current && depth < 5; depth += 1) {
    if ((current as { code?: string }).code === INVALID_TEXT_REPRESENTATION) {
      return current as { statusCode?: number; message?: string }
    }
    current = (current as { cause?: unknown }).cause
  }

  return null
}

export function invalidIdToNotFound(
  err: unknown,
  _req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const pgError = invalidTextError(err)

  if (!pgError) return next(err)

  // Tag both the wrapper and the cause: ErrorHandler reads whichever it treats
  // as primary, and the raw pg message ("invalid input syntax for type uuid")
  // is an implementation detail no caller should be shown.
  pgError.statusCode = 404
  pgError.message = 'Not found'
  const wrapper = err as { statusCode?: number; message?: string }

  wrapper.statusCode = 404
  wrapper.message = 'Not found'

  next(err)
}
