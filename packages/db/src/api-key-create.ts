// Creating a key through `@better-auth/api-key`. The plugin keeps the first
// characters (`start`) but hashes the rest; the last four are written to the key's
// `metadata` right after, so a key can be recognised by both ends, as « nvk_ab…wxyz ».
import type { ApiKeyPermissions } from '@faufil/domain'

import { eq } from 'drizzle-orm'

import { auth } from './auth'
import { db } from './db'
import { apiKeys } from './schema'

// `limits` null means no expiry and no throttling: an Agent key, whose use the
// Instance Manager controls by disabling the Agent. An instance key always has limits.
//
// The limit is the plugin's refilling quota (`remaining`, `refillAmount`,
// `refillInterval`), not its `rateLimit*` limiter. That limiter resets its counter only
// once the gap since the LAST request exceeds the window, so a key called steadily under
// its hourly limit still ends up refused. The quota is refilled once a full window has
// passed since the last refill: at most `requestsPerWindow` requests per window, and a
// key used under that rate is never refused.
export interface ApiKeyLimits {
	expiresInDays: number
	requestsPerWindow: number
	windowSeconds: number
}

export async function createUserApiKey(input: {
	userId: string
	name: string
	permissions: ApiKeyPermissions
	limits: ApiKeyLimits | null
}): Promise<{ id: string; key: string }> {
	const { limits } = input
	const created = await auth.api.createApiKey({
		body: {
			name: input.name,
			userId: input.userId,
			permissions: input.permissions,
			...(limits
				? {
						expiresIn: limits.expiresInDays * 86_400,
						remaining: limits.requestsPerWindow,
						refillAmount: limits.requestsPerWindow,
						refillInterval: limits.windowSeconds * 1000,
					}
				: {}),
		},
	})
	await db
		.update(apiKeys)
		.set({ metadata: JSON.stringify({ lastFour: created.key.slice(-4) }) })
		.where(eq(apiKeys.id, created.id))
	return { id: created.id, key: created.key }
}

// The `lastFour` written by `createUserApiKey`, null for an older key or unreadable metadata.
export function apiKeyLastFour(metadata: string | null): string | null {
	if (!metadata) return null
	try {
		const parsed: unknown = JSON.parse(metadata)
		const lastFour = (parsed as { lastFour?: unknown } | null)?.lastFour
		return typeof lastFour === 'string' ? lastFour : null
	} catch {
		return null
	}
}
