import { and, db, eq, zoneStatusChanges, zoneTypes, zones } from '@faufil/db'
import {
	createZoneInputSchema,
	generateId,
	setZoneStatusInputSchema,
	updateZoneInputSchema,
	zoneSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationMembership, requireOperationRole } from '../authorization'
import { insertReturning, requireEntityInOperation } from '../db-helpers'
import { emitZoneCreated, emitZoneDeleted, emitZoneUpdated } from '../realtime-events'
import { logSystemEvent } from '../system-journal'
import { protectedProcedure, router } from '../trpc'
import { zoneIsShown } from '../zone-obstacle'
import { changesObstacle, recomputeIfBlockingZone } from '../zone-recompute'

// A Zone isn't tied to one Organization's Assets the way Team/Asset writes are
// — the plain Operation-Role gate applies, not
// `requireOperationEditScope` — same reasoning as poi.ts's Admin/Éditeur door
// (`resolvePoiCreateDoor`/`requirePoiWriteScope`).
async function requireZoneEditScope(
	session: Parameters<typeof requireOperationRole>[0],
	operationId: string,
) {
	await requireOperationRole(session, operationId, ['ADMIN', 'EDITOR'])
}

export const zoneRouter = router({
	create: protectedProcedure
		.input(createZoneInputSchema)
		.output(zoneSchema)
		.mutation(async ({ ctx, input }) => {
			await requireZoneEditScope(ctx.session, input.operationId)

			// The Zone Type must belong to this Operation:
			// same reasoning as poi.create's own poiTypeId check.
			const zoneType = await requireEntityInOperation(
				db.select().from(zoneTypes).where(eq(zoneTypes.id, input.zoneTypeId)),
				input.operationId,
			)
			// A Zone's kind defaults to its chosen Zone Type's
			// `defaultKind` when the drawer didn't set it explicitly (an explicit
			// value always wins). Snapshot-copied here, then independent.
			const type = input.type ?? zoneType.defaultKind

			const id = generateId()
			const row = await insertReturning(
				db
					.insert(zones)
					.values({
						id,
						operationId: input.operationId,
						name: input.name,
						type,
						zoneTypeId: input.zoneTypeId,
						geometry: input.geometry,
					})
					.returning(),
			)

			logSystemEvent({
				operationId: row.operationId,
				actorId: ctx.session.user.id,
				code: 'ZONE_CREATED',
				description: `${row.name} créée.`,
				visibility: 'OPERATION',
				targetType: 'zone',
				targetId: row.id,
				targetLabel: row.name,
			})
			emitZoneCreated(row)
			recomputeIfBlockingZone(row)
			return row
		}),

	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(zoneSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			// /§7 — same rule as poi.ts's own `list` (see its
			// comment): a Zone archived by `importBatch.delete`, or belonging to an
			// archived Lot d'import, never appears here.
			return db
				.select()
				.from(zones)
				.where(and(eq(zones.operationId, input.operationId), zoneIsShown()))
		}),

	update: protectedProcedure
		.input(updateZoneInputSchema)
		.output(zoneSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db.select().from(zones).where(eq(zones.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireZoneEditScope(ctx.session, existing.operationId)

			// A changed zoneTypeId must stay within this Zone's own Operation.
			if (input.zoneTypeId !== undefined) {
				await requireEntityInOperation(
					db.select().from(zoneTypes).where(eq(zoneTypes.id, input.zoneTypeId)),
					existing.operationId,
				)
			}

			const { id, ...changes } = input
			await db.update(zones).set(changes).where(eq(zones.id, id))

			const [row] = await db.select().from(zones).where(eq(zones.id, id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			emitZoneUpdated(row)
			// Turned `interdite` or reshaped: the routes it now crosses go around it.
			// A rename or a new Zone Type changes nothing on the ground.
			if (changesObstacle(existing, row)) recomputeIfBlockingZone(row)
			return row
		}),

	// "Lever la zone" / "Réactiver la zone" — records an append-only history row
	// (the history retention rule doesn't apply, see zone_status_changes's schema comment)
	// alongside flipping the Zone's own status.
	setStatus: protectedProcedure
		.input(setZoneStatusInputSchema)
		.output(zoneSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db.select().from(zones).where(eq(zones.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireZoneEditScope(ctx.session, existing.operationId)

			await db.update(zones).set({ status: input.status }).where(eq(zones.id, input.id))
			await db.insert(zoneStatusChanges).values({
				id: generateId(),
				zoneId: input.id,
				status: input.status,
				changedByUserId: ctx.session.user.id,
			})

			const [row] = await db.select().from(zones).where(eq(zones.id, input.id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })

			logSystemEvent({
				operationId: row.operationId,
				actorId: ctx.session.user.id,
				code: 'ZONE_STATUS_CHANGED',
				description: `${row.name} → ${input.status}.`,
				visibility: 'OPERATION',
				targetType: 'zone',
				targetId: row.id,
				targetLabel: row.name,
			})
			// A status change is emitted as a plain `zone.updated` — the row carries
			// the new `status`, all a client needs to drop a `levé` Zone.
			emitZoneUpdated(row)
			// A reactivated (`levé`→`actif`) `interdite` Zone is an obstacle
			// again; a `levé` one is not, so recomputeIfBlockingZone no-ops on it.
			recomputeIfBlockingZone(row)
			return row
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db.select().from(zones).where(eq(zones.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireZoneEditScope(ctx.session, existing.operationId)

			// Hard delete, cascades to zone_status_changes.
			await db.delete(zones).where(eq(zones.id, input.id))

			logSystemEvent({
				operationId: existing.operationId,
				actorId: ctx.session.user.id,
				code: 'ZONE_DELETED',
				description: `${existing.name} supprimée.`,
				visibility: 'OPERATION',
				targetType: 'zone',
				targetId: existing.id,
				targetLabel: existing.name,
			})
			emitZoneDeleted(existing.id, existing.operationId)
		}),
})
