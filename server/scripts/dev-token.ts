import { parseArgs } from 'node:util'
import jwt from 'jsonwebtoken'
import { loadDotEnv, parseEnv, shouldUseSsl } from '../src/config/env.js'
import { PoolDb } from '../src/db/pool.js'

/**
 * Mints an access token for local use.
 *
 *   npm run token -- --role admin
 *   npm run token -- --email a.rivera@campus.edu
 *   npm run token -- --sub <uuid> --expires 7d
 *
 * The token is signed with SUPABASE_JWT_SECRET and carries the same claims a
 * Supabase Auth token does, so the API cannot tell the difference - which is
 * the point: the whole API and its test suite can be exercised with no
 * Supabase project in existence.
 *
 * This is a development tool. It only works for someone who already holds the
 * project's JWT secret, which is the same thing as being able to mint tokens
 * at all, so it grants nothing new. Do not run it against production.
 */
loadDotEnv()

const { values } = parseArgs({
  options: {
    role: { type: 'string' },
    email: { type: 'string' },
    sub: { type: 'string' },
    expires: { type: 'string', default: '12h' },
    help: { type: 'boolean', default: false },
  },
  allowPositionals: false,
})

if (values.help) {
  console.log(`Mint a CampusFix access token.

  --role <admin|technician|staff>  Use the first profile with this role (default: admin)
  --email <address>                Use the profile with this email
  --sub <uuid>                     Use this profile id directly, without a lookup
  --expires <duration>             Token lifetime, e.g. 30m, 12h, 7d (default: 12h)
`)
  process.exit(0)
}

const env = parseEnv()

if (env.NODE_ENV === 'production') {
  console.error('Refusing to mint a token with NODE_ENV=production.')
  process.exit(1)
}

interface Subject {
  id: string
  email: string
  role: string
}

async function resolveSubject(): Promise<Subject> {
  if (values.sub) {
    return { id: values.sub, email: values.email ?? 'unknown@campus.edu', role: 'unknown' }
  }

  const db = new PoolDb({ connectionString: env.DATABASE_URL, ssl: shouldUseSsl(env) })
  try {
    if (values.email) {
      const { rows } = await db.query<Subject>(
        'select id, email, role from profiles where lower(email) = lower($1)',
        [values.email],
      )
      const found = rows[0]
      if (!found) throw new Error(`No profile has the email ${values.email}. Run: npm run seed`)
      return found
    }

    const role = values.role ?? 'admin'
    const { rows } = await db.query<Subject>(
      'select id, email, role from profiles where role = $1 order by created_at asc, email asc limit 1',
      [role],
    )
    const found = rows[0]
    if (!found) {
      throw new Error(
        `No profile has the role "${role}". Run \`npm run seed\` to load the demonstration data, or pass --sub <uuid>.`,
      )
    }
    return found
  } finally {
    await db.close()
  }
}

try {
  const subject = await resolveSubject()
  const now = Math.floor(Date.now() / 1000)

  const token = jwt.sign(
    {
      sub: subject.id,
      email: subject.email,
      // `authenticated` is Supabase's own role claim, not a CampusFix role.
      // The role the API enforces is read from the profiles table.
      role: 'authenticated',
      aud: env.SUPABASE_JWT_AUDIENCE,
      iat: now,
      ...(env.SUPABASE_JWT_ISSUER ? { iss: env.SUPABASE_JWT_ISSUER } : {}),
    },
    env.SUPABASE_JWT_SECRET,
    { algorithm: 'HS256', expiresIn: values.expires as jwt.SignOptions['expiresIn'] },
  )

  console.log(`\n  profile  ${subject.email}  (${subject.role})`)
  console.log(`  id       ${subject.id}`)
  console.log(`  expires  in ${values.expires}\n`)
  console.log(token)
  console.log(`\nTry it:\n  curl -H "Authorization: Bearer ${'<paste the token>'}" http://127.0.0.1:${env.PORT}/api/me`)
  console.log('\nOr paste it into the Authorize box at http://127.0.0.1:' + env.PORT + '/api/docs\n')
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
