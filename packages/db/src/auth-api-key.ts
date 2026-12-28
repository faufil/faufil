// Instance API keys: a machine caller (the faufil.org site) acts as an
// existing User, closed-list permissions only.
//
// Deliberately NOT `enableSessionForAPIKeys`: that would mint a full session for the
// owner on every endpoint, defeating the closed list. `apps/api/src/api-key-context.ts`
// verifies the `x-api-key` header explicitly and hands the tRPC layer the key's
// permissions instead; `getSession` never resolves a key. Keys are created and revoked
// only through the Instance Manager tRPC router (the plugin's own `/api/auth/api-key/*`
// HTTP routes are blocked in apps/api/src/index.ts).

import { apiKey } from '@better-auth/api-key'

export function apiKeyPlugin() {
	return apiKey({
		defaultPrefix: 'nvk_',
		references: 'user',
		maximumNameLength: 100,
		// The plugin's limiter stays off: its default (10 requests/day) would break the
		// machine caller this exists for, and it counts from the last request, not per
		// window. An instance key is throttled by its refilling quota instead, set
		// at creation (`createUserApiKey`). An Agent key and a key created before quotas
		// existed have no quota.
		rateLimit: { enabled: false },
		// Lifetime of a key, in days. An instance key always gets one.
		keyExpiration: { minExpiresIn: 1, maxExpiresIn: 365 },
		schema: { apikey: { modelName: 'apiKey' } },
	})
}
