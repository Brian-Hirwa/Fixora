import { randomUUID } from 'node:crypto'
import type { RequestHandler } from 'express'

/**
 * Gives every request an id, echoed back in X-Request-Id.
 *
 * When a handler fails, the client gets a generic 500 and this id; the server
 * log holds the real error against the same id. That is what makes an opaque
 * error report traceable without leaking internals to the caller.
 *
 * An inbound X-Request-Id is honoured so a trace survives a proxy hop.
 */
export function requestId(): RequestHandler {
  return (req, res, next) => {
    const inbound = req.get('x-request-id')
    req.id = inbound && inbound.length <= 200 ? inbound : randomUUID()
    res.setHeader('X-Request-Id', req.id)
    next()
  }
}
