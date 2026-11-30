import { createApp } from './app.js'
import { appConfigFromEnv, loadDotEnv, parseEnv, shouldUseSsl } from './config/env.js'
import { PoolDb } from './db/pool.js'

/**
 * The only file that reads the environment and binds a port.
 *
 * Everything else takes its database and configuration as arguments, which is
 * what makes the application testable without a port or a real environment.
 */
loadDotEnv()

const env = parseEnv()
const config = appConfigFromEnv(env)

const db = new PoolDb({
  connectionString: env.DATABASE_URL,
  ssl: shouldUseSsl(env),
})

const app = createApp({ db, config })

const server = app.listen(env.PORT, () => {
  console.log(`CampusFix API listening on http://127.0.0.1:${env.PORT}`)
  console.log(`  Documentation  http://127.0.0.1:${env.PORT}/api/docs`)
  console.log(`  Health         http://127.0.0.1:${env.PORT}/api/health`)
  console.log(`  Environment    ${env.NODE_ENV}`)
})

/**
 * Finish in-flight requests, then release the connection pool. Without this,
 * a container restart can cut a transaction off mid-commit.
 */
async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received, shutting down.`)

  const forced = setTimeout(() => {
    console.error('Shutdown timed out after 10s; exiting.')
    process.exit(1)
  }, 10_000)
  forced.unref()

  server.close(async () => {
    try {
      await db.close()
    } catch (error) {
      console.error('Failed to close the database pool cleanly:', error)
    }
    clearTimeout(forced)
    process.exit(0)
  })
}

process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))
