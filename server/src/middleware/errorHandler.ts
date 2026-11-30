import type { ErrorRequestHandler, RequestHandler } from 'express'
import { z } from 'zod'
import { ApiError, type ErrorCode } from '../lib/ApiError.js'
import { PG_ERROR, isPgError, pgConstraint } from '../db/types.js'

/** The single response shape for every failure. Documented as ErrorResponse. */
interface ErrorBody {
  error: {
    code: ErrorCode
    message: string
    details?: Record<string, unknown>
  }
}

export function notFoundHandler(): RequestHandler {
  return (req, _res, next) => {
    next(
      new ApiError(
        404,
        'NOT_FOUND',
        `No route matches ${req.method} ${req.originalUrl}. See /api/docs for what this API offers.`,
      ),
    )
  }
}

export interface ErrorHandlerOptions {
  /** In development the 500 response carries the real message; in production it does not. */
  exposeInternals: boolean
  log?: (line: Record<string, unknown>) => void
}

/**
 * Converts anything thrown during a request into the documented error shape.
 *
 * Only ApiError carries a message meant for a caller. Everything else is a bug
 * or an unanticipated database condition, and becomes a bare INTERNAL_ERROR:
 * the real detail goes to the log against the request id, where it is useful,
 * instead of to the client, where it would leak internals.
 */
export function errorHandler(options: ErrorHandlerOptions): ErrorRequestHandler {
  const log = options.log ?? ((line) => console.error(JSON.stringify(line)))

  return (error, req, res, _next) => {
    const apiError = toApiError(error)

    if (apiError.status >= 500) {
      log({
        level: 'error',
        requestId: req.id,
        method: req.method,
        url: req.originalUrl,
        userId: req.user?.id ?? null,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      })
    }

    const body: ErrorBody = {
      error: {
        code: apiError.code,
        message:
          apiError.status >= 500 && !options.exposeInternals
            ? 'Something went wrong. The failure has been logged against this request id.'
            : apiError.message,
      },
    }
    if (apiError.details) body.error.details = apiError.details

    // If the response has already started streaming there is nothing useful to
    // send; closing the connection beats emitting a second set of headers.
    if (res.headersSent) {
      res.end()
      return
    }

    res.status(apiError.status).json(body)
  }
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error

  if (error instanceof z.ZodError) {
    // A schema that validated a value the handler built, rather than client
    // input - still worth reporting precisely.
    const { fieldErrors, formErrors } = z.flattenError(error)
    return ApiError.validationFailed({ fieldErrors, formErrors })
  }

  // express.json() rejects a malformed body with a SyntaxError carrying status 400.
  if (
    error instanceof SyntaxError &&
    'status' in error &&
    (error as { status?: number }).status === 400
  ) {
    return ApiError.badRequest('The request body is not valid JSON.')
  }

  if (isPgError(error, PG_ERROR.uniqueViolation)) {
    const constraint = pgConstraint(error)
    return ApiError.conflict(
      describeUniqueViolation(constraint),
      constraint ? { constraint } : undefined,
    )
  }

  if (isPgError(error, PG_ERROR.foreignKeyViolation)) {
    return ApiError.conflict(
      'That change refers to a record that does not exist, or removes one that is still in use.',
      { constraint: pgConstraint(error) ?? null },
    )
  }

  if (isPgError(error, PG_ERROR.checkViolation)) {
    // The services check their rules before writing, so reaching a CHECK means
    // a rule is missing upstream. Reported as a conflict rather than a 500,
    // because the database is right and the request is genuinely invalid.
    return ApiError.conflict('That change would break a database constraint.', {
      constraint: pgConstraint(error) ?? null,
    })
  }

  return ApiError.internal(error instanceof Error ? error.message : 'Unknown error')
}

function describeUniqueViolation(constraint: string | undefined): string {
  switch (constraint) {
    case 'assets_asset_tag_key':
      return 'An asset with that asset tag already exists.'
    case 'inventory_items_sku_key':
      return 'An inventory item with that SKU already exists.'
    case 'profiles_email_key':
      return 'A profile with that email address already exists.'
    case 'repairs_ticket_number_key':
      return 'That ticket number is already taken.'
    case 'repair_parts_pkey':
      return 'That part is already recorded against this repair. Adjust its quantity instead.'
    default:
      return 'That record already exists.'
  }
}
