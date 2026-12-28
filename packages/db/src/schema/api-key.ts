// `@better-auth/api-key` plugin table (model renamed `apiKey` in auth-api-key.ts
// so `usePlural` yields `api_keys`). Shaped by the plugin, so it mirrors its schema rather
// than the Faufil conventions; lives here, not in the generated `auth-schema.ts`.
// `referenceId` is polymorphic in the plugin (User or Organization, per config), hence no
// foreign key: account deletion removes a User's keys explicitly (account-deletion.ts).
// Keys are stored hashed (`key`).

import { boolean, index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

export const apiKeys = pgTable(
	'api_keys',
	{
		id: text('id').primaryKey(),
		configId: text('config_id').default('default').notNull(),
		name: text('name'),
		start: text('start'),
		referenceId: text('reference_id').notNull(),
		prefix: text('prefix'),
		key: text('key').notNull(),
		refillInterval: integer('refill_interval'),
		refillAmount: integer('refill_amount'),
		lastRefillAt: timestamp('last_refill_at'),
		enabled: boolean('enabled').default(true),
		rateLimitEnabled: boolean('rate_limit_enabled').default(true),
		rateLimitTimeWindow: integer('rate_limit_time_window').default(86400000),
		rateLimitMax: integer('rate_limit_max').default(10),
		requestCount: integer('request_count').default(0),
		remaining: integer('remaining'),
		lastRequest: timestamp('last_request'),
		expiresAt: timestamp('expires_at'),
		createdAt: timestamp('created_at').notNull(),
		updatedAt: timestamp('updated_at').notNull(),
		permissions: text('permissions'),
		metadata: text('metadata'),
	},
	(table) => [
		index('apiKeys_configId_idx').on(table.configId),
		index('apiKeys_referenceId_idx').on(table.referenceId),
		index('apiKeys_key_idx').on(table.key),
	],
)
