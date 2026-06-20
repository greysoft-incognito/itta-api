import type { NextFunction, Request, Response } from 'express'

import { randomUUID } from 'node:crypto'

export class RequestContext {
  static REQUEST_ID_HEADER: string = 'x-request-id'

  handle (req: Request, res: Response, next: NextFunction) {
    const suppliedId = req.header(RequestContext.REQUEST_ID_HEADER)
    const requestId = suppliedId && suppliedId.length <= 128 ? suppliedId : randomUUID()

    res.setHeader(RequestContext.REQUEST_ID_HEADER, requestId)
    next()
  }
}
