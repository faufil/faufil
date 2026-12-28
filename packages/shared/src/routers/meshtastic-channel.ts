// The Operation's Meshtastic channel config (the schema came first; its
// generation was deferred to T4, here). At the first private provisioning, `getOrCreate`
// generates the channel name + the two PSKs (position + messages) and stores them **once**
// (the table is 1:1 per Operation, unique on operationId); every later call returns the same
// row, so a second poste provisioning another node reuses the op's channel. `get` lets a
// second poste read the config to configure its own receiver node.
//
// The PSK is the channel key — sensitive: both procedures are gated to the
// Operation's Admin/Éditeur, the same gate the rest of the provisioning uses. The key is
// stored server-side (encrypted-at-rest is a deployment concern) precisely so a second poste
// can decrypt; the alternative (never store, share out-of-band) would break multi-poste.
import { db, eq, operationMeshtasticChannels } from '@faufil/db'
import { generateId, operationMeshtasticChannelSchema } from '@faufil/domain'
import { z } from 'zod'

import { requireOperationRole } from '../authorization'
import { requireRow } from '../db-helpers'
import { generateMeshtasticChannelConfig } from '../meshtastic-channel-config'
import { protectedProcedure, router } from '../trpc'

export const meshtasticChannelRouter = router({
	// Provision-or-fetch: idempotent. First call generates + stores; later calls return the
	// existing row (so a second node/poste on the same Operation shares the channel).
	getOrCreate: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(operationMeshtasticChannelSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN', 'EDITOR'])

			const [existing] = await db
				.select()
				.from(operationMeshtasticChannels)
				.where(eq(operationMeshtasticChannels.operationId, input.operationId))
			if (existing) return existing

			const config = generateMeshtasticChannelConfig()
			// `onConflictDoNothing` on the unique operationId makes a concurrent first
			// provisioning safe — the loser no-ops, then both re-select the winner's row.
			await db
				.insert(operationMeshtasticChannels)
				.values({ id: generateId(), operationId: input.operationId, ...config })
				.onConflictDoNothing({ target: operationMeshtasticChannels.operationId })
			const [insertedRow] = await db
				.select()
				.from(operationMeshtasticChannels)
				.where(eq(operationMeshtasticChannels.operationId, input.operationId))
			return requireRow(insertedRow)
		}),

	// Read the channel config (null until first provisioned) — lets a second poste configure
	// its receiver node on the op's channel.
	get: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(operationMeshtasticChannelSchema.nullable())
		.query(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN', 'EDITOR'])
			const [row] = await db
				.select()
				.from(operationMeshtasticChannels)
				.where(eq(operationMeshtasticChannels.operationId, input.operationId))
			return row ?? null
		}),
})
