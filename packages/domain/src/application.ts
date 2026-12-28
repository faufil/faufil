import { z } from 'zod'

// An Application is outside software a person authorizes, in the
// browser, to act with their account (OAuth 2.1, `@better-auth/oauth-provider`). It holds
// only the permissions the person accepted, and every call still passes the person's
// role checks.

// The closed list of lot 1. `positions:read` stands apart because positions
// are personal data. `training:write` creates, runs, reads and deletes
// the training Operations the same Application created for the same person, nothing else.
export const APPLICATION_PERMISSIONS = [
	'operations:read',
	'layers:read',
	'layers:write',
	'positions:read',
	'places:read',
	'training:write',
] as const
export const applicationPermissionSchema = z.enum(APPLICATION_PERMISSIONS)
export type ApplicationPermission = z.infer<typeof applicationPermissionSchema>

// OAuth's own scope for a refresh token that outlives the browser session it was issued
// in. Never shown to the person: it is how the token lasts, not something it can do.
export const APPLICATION_OFFLINE_SCOPE = 'offline_access'

// Every scope the authorization server knows. No `openid`: Faufil is an OAuth server
// here, not an OpenID Connect provider.
export const APPLICATION_SCOPES = [...APPLICATION_PERMISSIONS, APPLICATION_OFFLINE_SCOPE] as const

// The QGIS plugin, known to every instance under this fixed id. Seeded by
// the migration that creates the tables.
export const QGIS_APPLICATION_CLIENT_ID = 'faufil-qgis'

// Registre d'instance entries for an accord and its withdrawal.
export const APPLICATION_AUTHORIZED_AUDIT_ACTION = 'application.authorized'
export const APPLICATION_REVOKED_AUDIT_ACTION = 'application.revoked'

// One hour of access, renewable for 90 days without use.
export const APPLICATION_ACCESS_TOKEN_TTL_SECONDS = 60 * 60
export const APPLICATION_REFRESH_TOKEN_TTL_SECONDS = 90 * 24 * 60 * 60

// Keep only the permissions of the closed list, in its order: `offline_access` and any
// unknown scope are dropped.
export function toApplicationPermissions(scopes: readonly string[]): ApplicationPermission[] {
	return APPLICATION_PERMISSIONS.filter((permission) => scopes.includes(permission))
}

// One Application the signed-in person has authorized (`application.listMine`).
export const authorizedApplicationSchema = z.object({
	clientId: z.string(),
	name: z.string(),
	permissions: z.array(applicationPermissionSchema),
	authorizedAt: z.date(),
	lastUsedAt: z.date().nullable(),
})
export type AuthorizedApplication = z.infer<typeof authorizedApplicationSchema>

export const revokeApplicationInputSchema = z.object({ clientId: z.string().min(1) })
