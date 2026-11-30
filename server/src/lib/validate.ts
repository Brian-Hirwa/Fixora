import type { Request } from 'express'
import { z } from 'zod'
import { ApiError } from './ApiError.js'

/**
 * Request validation.
 *
 * Handlers parse their input as their first act, with the same Zod schemas
 * that the OpenAPI document is generated from. Parsing here rather than in a
 * wrapper middleware keeps the parsed value fully typed - the handler gets
 * `z.output<T>`, not an `unknown` it has to cast - and makes the validation
 * visible in the handler that depends on it.
 *
 * Unknown keys in an object schema are stripped by Zod's default behaviour,
 * so a client sending extra fields is not an error, it just has no effect.
 */

function fail(source: string, error: z.ZodError): never {
  const { fieldErrors, formErrors } = z.flattenError(error)
  throw ApiError.validationFailed(
    { source, fieldErrors, ...(formErrors.length > 0 ? { formErrors } : {}) },
    `The request ${source} is not valid.`,
  )
}

export function parseBody<T extends z.ZodType>(schema: T, req: Request): z.output<T> {
  const result = schema.safeParse(req.body)
  if (!result.success) fail('body', result.error)
  return result.data
}

export function parseQuery<T extends z.ZodType>(schema: T, req: Request): z.output<T> {
  const result = schema.safeParse(req.query)
  if (!result.success) fail('query string', result.error)
  return result.data
}

export function parseParams<T extends z.ZodType>(schema: T, req: Request): z.output<T> {
  const result = schema.safeParse(req.params)
  if (!result.success) fail('path', result.error)
  return result.data
}
