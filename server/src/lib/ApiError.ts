/**
 * Every error the API returns on purpose is an ApiError. The error handler
 * formats these; anything else that reaches it is treated as a bug and becomes
 * a bare 500, because an unexpected error's message is not a contract.
 */

export const ERROR_CODES = [
  'BAD_REQUEST',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'INVALID_TRANSITION',
  'VALIDATION_FAILED',
  'INSUFFICIENT_STOCK',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

export type ErrorDetails = Record<string, unknown>

export class ApiError extends Error {
  readonly status: number
  readonly code: ErrorCode
  readonly details?: ErrorDetails

  constructor(status: number, code: ErrorCode, message: string, details?: ErrorDetails) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    if (details !== undefined) this.details = details
  }

  static badRequest(message: string, details?: ErrorDetails): ApiError {
    return new ApiError(400, 'BAD_REQUEST', message, details)
  }

  static unauthenticated(message = 'Authentication is required.'): ApiError {
    return new ApiError(401, 'UNAUTHENTICATED', message)
  }

  static forbidden(message = 'You do not have permission to do that.'): ApiError {
    return new ApiError(403, 'FORBIDDEN', message)
  }

  /** `what` names the resource, e.g. "Repair" - the id is appended for the caller. */
  static notFound(what: string, id?: string): ApiError {
    return new ApiError(
      404,
      'NOT_FOUND',
      id ? `${what} ${id} was not found.` : `${what} was not found.`,
    )
  }

  static conflict(message: string, details?: ErrorDetails): ApiError {
    return new ApiError(409, 'CONFLICT', message, details)
  }

  /**
   * A repair cannot move between those two states. The response names the
   * current status and what is legal from there, so a client does not have to
   * carry its own copy of the workflow to show a useful message.
   */
  static invalidTransition(from: string, to: string, allowed: readonly string[]): ApiError {
    const legal = allowed.length > 0 ? allowed.join(', ') : 'nothing - this status is final'
    return new ApiError(
      409,
      'INVALID_TRANSITION',
      `A repair cannot move from ${from} to ${to}. Allowed from ${from}: ${legal}.`,
      { from, to, allowed },
    )
  }

  static validationFailed(details: ErrorDetails, message = 'The request body is not valid.'): ApiError {
    return new ApiError(422, 'VALIDATION_FAILED', message, details)
  }

  static insufficientStock(itemName: string, available: number, requested: number): ApiError {
    return new ApiError(
      422,
      'INSUFFICIENT_STOCK',
      `Only ${available} of "${itemName}" in stock, but ${requested} was requested.`,
      { available, requested },
    )
  }

  static internal(message = 'Something went wrong.'): ApiError {
    return new ApiError(500, 'INTERNAL_ERROR', message)
  }
}
