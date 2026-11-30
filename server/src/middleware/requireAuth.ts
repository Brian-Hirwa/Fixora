import type { RequestHandler } from 'express'
import jwt from 'jsonwebtoken'
import type { AppConfig } from '../config/env.js'
import type { Db } from '../db/types.js'
import { ApiError } from '../lib/ApiError.js'
import { findProfileById } from '../repositories/profiles.repo.js'
import type { Role } from '../schemas/common.js'

export interface AuthenticatedUser {
  id: string
  email: string
  fullName: string
  role: Role
}

export interface AuthDeps {
  db: Db
  config: AppConfig
}

/**
 * Verifies the bearer token and attaches the caller's profile.
 *
 * Supabase Auth signs access tokens with the project's JWT secret, so the
 * signature is checked locally: no network round trip to Supabase on every
 * request, and the service-role key is never needed. HS256 only - a token
 * presented with any other algorithm (or `none`) is rejected rather than
 * trusted, which is the classic JWT verification mistake.
 *
 * The token establishes *who* the caller is. The role that decides what they
 * may do is read from our own `profiles` table, never from a token claim: a
 * claim is only as trustworthy as whoever minted it, and roles change without
 * the user signing in again.
 */
export function requireAuth({ db, config }: AuthDeps): RequestHandler {
  return async (req, _res, next) => {
    try {
      const token = bearerToken(req.get('authorization'))

      let claims: jwt.JwtPayload
      try {
        const verified = jwt.verify(token, config.jwtSecret, {
          algorithms: ['HS256'],
          audience: config.jwtAudience,
          ...(config.jwtIssuer ? { issuer: config.jwtIssuer } : {}),
        })
        if (typeof verified === 'string') {
          throw ApiError.unauthenticated('The access token does not carry any claims.')
        }
        claims = verified
      } catch (error) {
        throw asAuthError(error)
      }

      const subject = typeof claims.sub === 'string' ? claims.sub : null
      if (!subject) {
        throw ApiError.unauthenticated('The access token has no subject claim.')
      }

      const profile = await findProfileById(db, subject)
      if (!profile) {
        // A real Supabase user who has no row here. Worth distinguishing from a
        // bad token, because the fix is different: provision the profile.
        throw ApiError.unauthenticated(
          `No CampusFix profile exists for user ${subject}. An administrator needs to create one before this account can use the API.`,
        )
      }

      req.user = {
        id: profile.id,
        email: profile.email,
        fullName: profile.fullName,
        role: profile.role,
      }
      next()
    } catch (error) {
      next(error)
    }
  }
}

function bearerToken(header: string | undefined): string {
  if (!header) {
    throw ApiError.unauthenticated('Send an access token in the Authorization header: "Bearer <token>".')
  }
  const [scheme, value] = header.split(' ')
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !value) {
    throw ApiError.unauthenticated('The Authorization header must read "Bearer <token>".')
  }
  return value.trim()
}

function asAuthError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (error instanceof jwt.TokenExpiredError) {
    return ApiError.unauthenticated('Your session has expired. Sign in again.')
  }
  if (error instanceof jwt.NotBeforeError) {
    return ApiError.unauthenticated('This access token is not valid yet.')
  }
  if (error instanceof jwt.JsonWebTokenError) {
    // Covers a bad signature, a malformed token and a rejected audience or
    // issuer. The specific reason is deliberately not echoed back.
    return ApiError.unauthenticated('The access token is not valid.')
  }
  return ApiError.unauthenticated('The access token could not be verified.')
}

/**
 * Narrows `req.user` for handlers mounted behind requireAuth. Reaching the
 * throw means a route was wired up without the middleware, which is a
 * programming error rather than a client one.
 */
export function currentUser(req: { user?: AuthenticatedUser }): AuthenticatedUser {
  if (!req.user) {
    throw ApiError.internal('This route requires authentication but was mounted without requireAuth.')
  }
  return req.user
}
