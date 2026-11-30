import { z } from 'zod'
import { RoleSchema } from './common.js'
import { register } from './registry.js'

/**
 * A profile is the application's record of an authenticated user: the identity
 * comes from Supabase Auth, the role and the directory details come from here.
 */
export const ProfileSchema = register(
  'Profile',
  z.object({
    id: z.uuid().describe('Matches the Supabase auth user id.'),
    email: z.string(),
    fullName: z.string(),
    role: RoleSchema,
    roleTitle: z.string().nullable(),
    department: z.string().nullable(),
    avatarInitials: z.string().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  }),
)

export type Profile = z.infer<typeof ProfileSchema>

/**
 * Fields a user may change about themselves. Role is absent on purpose: nobody
 * promotes themselves through this endpoint.
 */
export const UpdateMeBodySchema = register(
  'UpdateMeBody',
  z.object({
    fullName: z.string().trim().min(1).max(120).optional(),
    roleTitle: z.string().trim().max(120).nullable().optional(),
    department: z.string().trim().max(120).nullable().optional(),
    avatarInitials: z.string().trim().max(4).nullable().optional(),
  }),
)

export type UpdateMeBody = z.infer<typeof UpdateMeBodySchema>
