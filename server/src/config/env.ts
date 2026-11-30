import { z } from 'zod'

/**
 * Environment parsing, in one place, validated once at startup.
 *
 * A server that boots with a missing secret and only fails on the first
 * request is harder to diagnose than one that refuses to start, so every
 * variable the API needs is required here.
 */

const booleanish = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1')

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),

  /** Comma-separated list of browser origins allowed to call this API. */
  CORS_ORIGIN: z.string().default('http://127.0.0.1:5180'),

  /**
   * Postgres connection string. Works with either Supabase's connection string
   * (Project Settings -> Database -> Connection string) or a local database.
   */
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  /** Defaults on for a Supabase host, off for anything local. */
  DATABASE_SSL: booleanish.optional(),

  /**
   * Supabase signs access tokens with this secret (Project Settings -> API ->
   * JWT Secret). The API verifies signatures with it locally, so no network
   * call and no service-role key are involved in authenticating a request.
   */
  SUPABASE_JWT_SECRET: z
    .string()
    .min(16, 'SUPABASE_JWT_SECRET looks too short to be a real JWT secret'),

  SUPABASE_JWT_AUDIENCE: z.string().default('authenticated'),

  /** Optional: when set, tokens must also carry this issuer. */
  SUPABASE_JWT_ISSUER: z.string().optional(),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
})

export type Env = z.infer<typeof envSchema>

/**
 * Configuration the Express app itself needs. Deliberately narrower than Env:
 * the app factory takes this, so tests can construct an app without a
 * database URL or any real environment at all.
 */
export interface AppConfig {
  nodeEnv: Env['NODE_ENV']
  corsOrigins: string[]
  jwtSecret: string
  jwtAudience: string
  jwtIssuer?: string
  rateLimit: { windowMs: number; max: number }
}

/** Reads server/.env if it exists. Absent file is fine - real environments set real variables. */
export function loadDotEnv(): void {
  try {
    process.loadEnvFile()
  } catch {
    // No .env file. Nothing to do.
  }
}

export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source)
  if (!result.success) {
    const issues = Object.entries(z.flattenError(result.error).fieldErrors)
      .map(([key, messages]) => `  ${key}: ${(messages ?? []).join(', ')}`)
      .join('\n')
    throw new Error(
      `Invalid server environment:\n${issues}\n\n` +
        'Copy server/.env.example to server/.env and fill in the values.',
    )
  }
  return result.data
}

export function appConfigFromEnv(env: Env): AppConfig {
  return {
    nodeEnv: env.NODE_ENV,
    corsOrigins: env.CORS_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    jwtSecret: env.SUPABASE_JWT_SECRET,
    jwtAudience: env.SUPABASE_JWT_AUDIENCE,
    ...(env.SUPABASE_JWT_ISSUER ? { jwtIssuer: env.SUPABASE_JWT_ISSUER } : {}),
    rateLimit: { windowMs: env.RATE_LIMIT_WINDOW_MS, max: env.RATE_LIMIT_MAX },
  }
}

/** True when the connection string points at a host that requires TLS. */
export function shouldUseSsl(env: Env): boolean {
  if (env.DATABASE_SSL !== undefined) return env.DATABASE_SSL
  return /supabase\.(co|com|net)/i.test(env.DATABASE_URL)
}
