// Verifying a key through `@better-auth/api-key`, with the plugin's `permissions`
// (JSON text or parsed, depending on the code path) normalised to one shape.
import { type ApiKeyPermissions, parseApiKeyPermissions } from '@faufil/domain'

import { auth } from './auth'

export { apiKeyLastFour, createUserApiKey, type ApiKeyLimits } from './api-key-create'

export interface VerifiedApiKey {
	id: string
	ownerUserId: string
	permissions: ApiKeyPermissions
}

// A valid key past its hourly limit. Told apart from an invalid key so the API
// answers 429, not 401: the caller should wait, not throw its key away.
export interface RateLimitedApiKey {
	rateLimited: true
}

// null for any invalid key: unknown, revoked (disabled), expired. Also stamps the
// key's last use and counts the request against its limit.
export async function verifyUserApiKey(
	key: string,
): Promise<VerifiedApiKey | RateLimitedApiKey | null> {
	const result = await auth.api.verifyApiKey({ body: { key } })
	// The quota of the window is used up (`createUserApiKey`); refilled at the next window.
	if (result.error?.code === 'USAGE_EXCEEDED') return { rateLimited: true }
	if (!result.valid || !result.key) return null
	return {
		id: result.key.id,
		ownerUserId: result.key.referenceId,
		permissions: parseApiKeyPermissions(result.key.permissions),
	}
}
