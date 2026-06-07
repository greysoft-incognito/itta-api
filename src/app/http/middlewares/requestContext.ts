import type { NextFunction, Request, Response } from 'express'

import { randomUUID } from 'node:crypto'

const REQUEST_ID_HEADER = 'x-request-id'

export const requestContext = (req: Request, res: Response, next: NextFunction) => {
  const suppliedId = req.header(REQUEST_ID_HEADER)
  const requestId = suppliedId && suppliedId.length <= 128 ? suppliedId : randomUUID()

  res.setHeader(REQUEST_ID_HEADER, requestId)
  next()
}
