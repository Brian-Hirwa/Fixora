import { Router } from 'express'
import helmet from 'helmet'
import swaggerUi from 'swagger-ui-express'

/**
 * Serves the OpenAPI document and the Swagger UI that reads it.
 *
 *   GET /api/docs             the browsable UI
 *   GET /api/docs/openapi.json  the raw document
 *
 * Swagger UI needs inline styles and scripts, which the strict Content
 * Security Policy the rest of the API sends would block. Rather than weaken
 * that policy everywhere for the sake of one page, this router carries its own
 * relaxed one and is mounted ahead of the global helmet.
 */
export function docsRouter(document: Record<string, unknown>): Router {
  const router = Router()

  router.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
        },
      },
      // The UI is served from the same origin it calls, so it needs no
      // cross-origin isolation, and those headers break its asset loading.
      crossOriginEmbedderPolicy: false,
    }),
  )

  router.get('/openapi.json', (_req, res) => {
    res.json(document)
  })

  router.use(
    '/',
    swaggerUi.serve,
    swaggerUi.setup(document, {
      customSiteTitle: 'CampusFix API',
      swaggerOptions: {
        // Keeps a pasted token across page reloads, so exploring the API does
        // not mean re-authorising after every click.
        persistAuthorization: true,
        docExpansion: 'list',
        defaultModelsExpandDepth: 1,
        tryItOutEnabled: true,
      },
    }),
  )

  return router
}
