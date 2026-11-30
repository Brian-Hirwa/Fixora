import type { Db } from '../db/types.js'
import { toIso } from '../lib/dates.js'
import type { Profile, UpdateMeBody } from '../schemas/profile.schema.js'
import type { Role } from '../schemas/common.js'

interface ProfileRow {
  id: string
  email: string
  full_name: string
  role: Role
  role_title: string | null
  department: string | null
  avatar_initials: string | null
  created_at: Date | string
  updated_at: Date | string
}

function toProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    roleTitle: row.role_title,
    department: row.department,
    avatarInitials: row.avatar_initials,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }
}

const COLUMNS = `
  id, email, full_name, role, role_title, department, avatar_initials, created_at, updated_at
`

export async function findProfileById(db: Db, id: string): Promise<Profile | null> {
  const { rows } = await db.query<ProfileRow>(
    `select ${COLUMNS} from profiles where id = $1`,
    [id],
  )
  return rows[0] ? toProfile(rows[0]) : null
}

export async function findProfileByEmail(db: Db, email: string): Promise<Profile | null> {
  const { rows } = await db.query<ProfileRow>(
    `select ${COLUMNS} from profiles where lower(email) = lower($1)`,
    [email],
  )
  return rows[0] ? toProfile(rows[0]) : null
}

export async function updateProfile(db: Db, id: string, patch: UpdateMeBody): Promise<Profile | null> {
  // Build the SET list from the fields actually present, so an omitted field
  // keeps its value and an explicit null clears it.
  const sets: string[] = []
  const values: unknown[] = []

  const assign = (column: string, value: unknown) => {
    values.push(value)
    sets.push(`${column} = $${values.length}`)
  }

  if (patch.fullName !== undefined) assign('full_name', patch.fullName)
  if (patch.roleTitle !== undefined) assign('role_title', patch.roleTitle)
  if (patch.department !== undefined) assign('department', patch.department)
  if (patch.avatarInitials !== undefined) assign('avatar_initials', patch.avatarInitials)

  if (sets.length === 0) return findProfileById(db, id)

  values.push(id)
  const { rows } = await db.query<ProfileRow>(
    `update profiles set ${sets.join(', ')} where id = $${values.length} returning ${COLUMNS}`,
    values,
  )
  return rows[0] ? toProfile(rows[0]) : null
}

/** Used when creating a repair on someone else's behalf, to resolve the reporter. */
export async function profileExists(db: Db, id: string): Promise<boolean> {
  const { rows } = await db.query<{ exists: boolean }>(
    'select exists (select 1 from profiles where id = $1) as exists',
    [id],
  )
  return rows[0]?.exists ?? false
}
