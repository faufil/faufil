// Instance Manager surface for instance API keys: list / create /
// revoke. A key acts as its owner (the Instance Manager who creates it) but only for
// the closed list of permissions it carries (see `protectedOrApiKeyProcedure`).
//
// Keys are created server-side through Better Auth's `createApiKey` (hashed at rest,
// shown once), never through the plugin's HTTP routes, which apps/api blocks. This
// router is itself `protectedProcedure`: a key cannot manage keys.
import { agents, and, apiKeys, createUserApiKey, db, desc, eq, isNull, users } from '@faufil/db'
import {
	API_KEY_RATE_LIMIT_WINDOW_SECONDS,
	type CreatedInstanceApiKey,
	type InstanceApiKey,
	createInstanceApiKeyInputSchema,
	createdInstanceApiKeySchema,
	instanceApiKeySchema,
	parseApiKeyPermissions,
	permissionToStatement,
	statementToPermissions,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireInstanceManager } from '../authorization'
import { logInstanceAuditEvent } from '../instance-audit'
import { protectedProcedure, router } from '../trpc'

function selectKeysWithOwner() {
	return db
		.select({
			id: apiKeys.id,
			name: apiKeys.name,
			start: apiKeys.start,
			permissions: apiKeys.permissions,
			referenceId: apiKeys.referenceId,
			enabled: apiKeys.enabled,
			createdAt: apiKeys.createdAt,
			lastRequest: apiKeys.lastRequest,
			expiresAt: apiKeys.expiresAt,
			refillAmount: apiKeys.refillAmount,
			refillInterval: apiKeys.refillInterval,
			ownerEmail: users.email,
			ownerName: users.name,
		})
		.from(apiKeys)
		.leftJoin(users, eq(users.id, apiKeys.referenceId))
		.leftJoin(agents, eq(agents.userId, apiKeys.referenceId))
}

// Agent keys are managed by `instanceAgent` alone.
const notAnAgentKey = isNull(agents.userId)

type KeyRow = Awaited<ReturnType<typeof selectKeysWithOwner>>[number]

function toInstanceApiKey(row: KeyRow): InstanceApiKey {
	return {
		id: row.id,
		name: row.name,
		start: row.start,
		permissions: statementToPermissions(parseApiKeyPermissions(row.permissions)),
		ownerUserId: row.referenceId,
		ownerEmail: row.ownerEmail,
		ownerName: row.ownerName?.trim() || null,
		createdAt: row.createdAt,
		lastUsedAt: row.lastRequest,
		revoked: row.enabled === false,
		expiresAt: row.expiresAt,
		rateLimitPerHour: rateLimitPerHour(row),
	}
}

// Requests an hour, whatever window the quota was stored with. null when the key has no
// quota (an older key, created before quotas existed).
function rateLimitPerHour(row: KeyRow): number | null {
	if (!row.refillAmount || !row.refillInterval) return null
	return Math.round((row.refillAmount * 3_600_000) / row.refillInterval)
}

export const instanceApiKeyRouter = router({
	list: protectedProcedure.output(z.array(instanceApiKeySchema)).query(async ({ ctx }) => {
		await requireInstanceManager(ctx.session)
		const rows = await selectKeysWithOwner().where(notAnAgentKey).orderBy(desc(apiKeys.createdAt))
		return rows.map(toInstanceApiKey)
	}),

	// The clear key is in this response and nowhere else: only a hash is stored.
	create: protectedProcedure
		.input(createInstanceApiKeyInputSchema)
		.output(createdInstanceApiKeySchema)
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			const created = await createUserApiKey({
				userId: ctx.session.user.id,
				name: input.name,
				permissions: permissionToStatement(input.permission),
				limits: {
					expiresInDays: input.expiresInDays,
					requestsPerWindow: input.rateLimitPerHour,
					windowSeconds: API_KEY_RATE_LIMIT_WINDOW_SECONDS,
				},
			})

			const [row] = await selectKeysWithOwner().where(eq(apiKeys.id, created.id))
			if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })

			await logInstanceAuditEvent({
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
				action: 'instanceApiKey.created',
				targetType: 'instanceApiKey',
				targetId: created.id,
				description: `Création de la clé d'API « ${input.name} » (${input.permission}, ${input.expiresInDays} jours, ${input.rateLimitPerHour} requêtes par heure)`,
				metadata: {
					expiresInDays: input.expiresInDays,
					rateLimitPerHour: input.rateLimitPerHour,
				},
			})
			const result: CreatedInstanceApiKey = { ...toInstanceApiKey(row), key: created.key }
			return result
		}),

	// Disabled, not deleted: the row stays so the list and the register still tell
	// which key was revoked. A disabled key verifies as invalid -> UNAUTHORIZED.
	revoke: protectedProcedure
		.input(z.object({ id: z.string().min(1) }))
		.output(instanceApiKeySchema)
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			const [existing] = await selectKeysWithOwner().where(
				and(eq(apiKeys.id, input.id), notAnAgentKey),
			)
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })

			await db.update(apiKeys).set({ enabled: false }).where(eq(apiKeys.id, input.id))
			await logInstanceAuditEvent({
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
				action: 'instanceApiKey.revoked',
				targetType: 'instanceApiKey',
				targetId: input.id,
				description: `Révocation de la clé d'API « ${existing.name ?? input.id} »`,
			})
			return toInstanceApiKey({ ...existing, enabled: false })
		}),
})
