import { z } from 'zod'

// Instance API keys: a machine caller (the faufil.org site) acts as
// an existing User, restricted to a CLOSED list of permissions. A key reaches only the
// procedures that explicitly ask for one of its permissions; everything else answers
// FORBIDDEN, even when the owning User would be allowed.

// Where the key travels. The plugin's own default, named here so the API and its
// tests read one constant.
export const INSTANCE_API_KEY_HEADER = 'x-api-key'

// Permissions an Instance Manager may put on a new key. Wire format
// `<resource>:<action>[:<qualifier>]`; stored in Better Auth's own shape
// `{ resource: [action[:qualifier]] }`.
export const INSTANCE_API_KEY_PERMISSIONS = ['provisioningInvite:create:TRIAL'] as const
export const instanceApiKeyPermissionSchema = z.enum(INSTANCE_API_KEY_PERMISSIONS)
export type InstanceApiKeyPermission = z.infer<typeof instanceApiKeyPermissionSchema>

// Better Auth's permission statement: resource -> granted actions.
export type ApiKeyPermissions = Record<string, string[]>

// A stored `permissions` value is JSON text (or already parsed, depending on the
// plugin's code path): normalise to a statement, `{}` for anything unusable.
export function parseApiKeyPermissions(raw: unknown): ApiKeyPermissions {
	if (!raw) return {}
	if (typeof raw !== 'string') return raw as ApiKeyPermissions
	try {
		const parsed: unknown = JSON.parse(raw)
		return parsed && typeof parsed === 'object' ? (parsed as ApiKeyPermissions) : {}
	} catch {
		return {}
	}
}

// `provisioningInvite:create:TRIAL` -> `{ provisioningInvite: ['create:TRIAL'] }`.
export function permissionToStatement(permission: string): ApiKeyPermissions {
	const separator = permission.indexOf(':')
	return { [permission.slice(0, separator)]: [permission.slice(separator + 1)] }
}

// The inverse, for display: every `<resource>:<action>` a stored statement grants.
export function statementToPermissions(statement: ApiKeyPermissions | null | undefined): string[] {
	if (!statement) return []
	return Object.entries(statement).flatMap(([resource, actions]) =>
		actions.map((action) => `${resource}:${action}`),
	)
}

// Closed list: true only when the exact permission is on the key. No wildcard, no
// inheritance from the owner.
export function apiKeyHasPermission(
	statement: ApiKeyPermissions | null | undefined,
	permission: string,
): boolean {
	return statementToPermissions(statement).includes(permission)
}

const INVITE_CREATE_PREFIX = 'provisioningInvite:create:'

// The Tiers a key may issue Provisioning Invitations for, read from its
// `provisioningInvite:create:<TIER>` permissions. The tier is a plain string so a
// permission can be declared before the Tier exists in `organizationTierSchema`.
export function apiKeyInviteTiers(statement: ApiKeyPermissions | null | undefined): string[] {
	return statementToPermissions(statement)
		.filter((permission) => permission.startsWith(INVITE_CREATE_PREFIX))
		.map((permission) => permission.slice(INVITE_CREATE_PREFIX.length))
}

// Every new instance key expires and is throttled. The bounds are the
// plugin's own (`keyExpiration` in packages/db/src/auth-api-key.ts): 1 to 365 days.
export const API_KEY_EXPIRY_DAY_CHOICES = [30, 90, 365] as const
export const API_KEY_MAX_EXPIRY_DAYS = 365
export const API_KEY_DEFAULT_EXPIRY_DAYS = 365
// Requests per hour, counted by the plugin's refilling quota on each verification. The faufil.org site
// issues a handful of invitations a day; 1000 leaves room without letting a leaked key
// hammer the API.
export const API_KEY_RATE_LIMIT_WINDOW_SECONDS = 3600
export const API_KEY_DEFAULT_RATE_LIMIT_PER_HOUR = 1000
export const API_KEY_MAX_RATE_LIMIT_PER_HOUR = 100_000

export const createInstanceApiKeyInputSchema = z.object({
	name: z.string().trim().min(1).max(100),
	permission: instanceApiKeyPermissionSchema,
	expiresInDays: z
		.number()
		.int()
		.min(1)
		.max(API_KEY_MAX_EXPIRY_DAYS)
		.default(API_KEY_DEFAULT_EXPIRY_DAYS),
	rateLimitPerHour: z
		.number()
		.int()
		.min(1)
		.max(API_KEY_MAX_RATE_LIMIT_PER_HOUR)
		.default(API_KEY_DEFAULT_RATE_LIMIT_PER_HOUR),
})
export type CreateInstanceApiKeyInput = z.input<typeof createInstanceApiKeyInputSchema>

export const instanceApiKeySchema = z.object({
	id: z.string(),
	name: z.string().nullable(),
	// First characters of the key, to tell keys apart; never enough to use it.
	start: z.string().nullable(),
	permissions: z.array(z.string()),
	ownerUserId: z.string(),
	ownerEmail: z.string().nullable(),
	// Shown instead of the e-mail when the person has a name.
	ownerName: z.string().nullable(),
	createdAt: z.date(),
	lastUsedAt: z.date().nullable(),
	revoked: z.boolean(),
	// Null on a key created before expiry and throttling existed: it never
	// expires and has no limit until it is revoked and replaced.
	expiresAt: z.date().nullable(),
	rateLimitPerHour: z.number().nullable(),
})
export type InstanceApiKey = z.infer<typeof instanceApiKeySchema>

// Creation response: the only moment the clear key exists.
export const createdInstanceApiKeySchema = instanceApiKeySchema.extend({
	key: z.string(),
})
export type CreatedInstanceApiKey = z.infer<typeof createdInstanceApiKeySchema>
