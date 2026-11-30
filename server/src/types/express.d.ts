import type { AuthenticatedUser } from '../middleware/requireAuth.js'

declare global {
  namespace Express {
    interface Request {
      /** Correlates log lines with the response's X-Request-Id header. */
      id: string
      /** Set by requireAuth. Absent on public routes. */
      user?: AuthenticatedUser
    }
  }
}

export {}
