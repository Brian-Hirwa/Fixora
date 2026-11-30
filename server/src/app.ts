import cors from 'cors'
import express, { type Express, type RequestHandler } from 'express'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import type { AppConfig } from './config/env.js'
import type { Db } from './db/types.js'
import { buildOpenApiDocument } from './docs/openapi.js'
import { docsRouter } from './docs/swagger.js'
import { ApiError } from './lib/ApiError.js'
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js'
import { requestId } from './middleware/requestId.js'
import { allRoutes, mountRoutes } from './routes/index.js'

export interface CreateAppOptions {
  db: Db
  config: AppConfig
  /** Off in tests, where a shared limiter would make results depend on test order. */
  enableRateLimit?: boolean
}

/**
 * Builds the Express application.
 *
 * A factory rather than a module-level `app`, and it never calls `listen`:
 * binding a port is src/index.ts's job. That is what lets the test suite stand
 * up an app per test file over its own in-process database, with no ports and
 * no shared state between files.
 */
export function createApp({ db, config, enableRateLimit = true }: CreateAppOptions): Express {
  const app = express()

  // Behind a proxy (or Supabase/Render/Fly), the client address needed for
  // rate limiting is in X-Forwarded-For rather than on the socket.
  app.set('trust proxy', 1)
  app.disable('x-powered-by')

  app.use(requestId())

  const routes = allRoutes(db)

  // Documentation is mounted first, with its own relaxed CSP. See docs/swagger.ts.
  app.use('/api/docs', docsRouter(buildOpenApiDocument(routes)))

  app.use(helmet())
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
      exposedHeaders: ['X-Request-Id'],
    }),
  )
  // 1 MB is generous for this API's largest body and small enough that a
  // runaway client cannot exhaust memory.
  app.use(express.json({ limit: '1mb' }))

  app.use(
    '/api',
    mountRoutes(routes, {
      db,
      config,
      ...(enableRateLimit ? { rateLimiter: buildRateLimiter(config) } : {}),
    }),
  )

  // A bare GET / is a person checking whether anything is there.
  app.get('/', (_req, res) => {
    res.json({
      name: 'CampusFix API',
      documentation: '/api/docs',
      health: '/api/health',
    })
  })

  app.use(notFoundHandler())
  app.use(
    errorHandler({
      exposeInternals: config.nodeEnv !== 'production',
    }),
  )

  return app
}

/**
 * Rate limits the mutating routes only. Reads are what a dashboard does
 * constantly and are cheap; it is the writes that are worth protecting.
 */
function buildRateLimiter(config: AppConfig): RequestHandler {
  return rateLimit({
    windowMs: config.rateLimit.windowMs,
    limit: config.rateLimit.max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // Routed through the normal error path so a 429 has the same body shape as
    // every other error this API returns.
    handler: (_req, _res, next) => {
      next(
        new ApiError(
          429,
          'RATE_LIMITED',
          'Too many changes in a short time. Wait a moment and try again.',
        ),
      )
    },
  })
}
