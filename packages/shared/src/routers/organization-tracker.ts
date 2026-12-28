import { and, assets, db, desc, eq, operations, organizationTrackers, trackers } from '@faufil/db'
import {
	bindOrganizationTrackerInputSchema,
	createOrganizationTrackerInputSchema,
	generateId,
	organizationTrackerBindingSchema,
	organizationTrackerSchema,
	organizationTrackerWithStatusSchema,
	updateOrganizationTrackerInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationRole, requireOrgRole } from '../authorization'
import { insertReturning } from '../db-helpers'
import { claimDeviceForBinding } from '../organization-tracker-bind'
import { deriveOrganizationTrackerStatus, readTrackerFreshnessConfig } from '../tracker-freshness'
import { protectedProcedure, router } from '../trpc'

// The "Mes balises" registry: the durable, Organization-scoped list of
// physical Meshtastic devices, plus binding a device to a Moyen for the duration of an
// Operation. Registry CRUD is gated to the Organization's Admin/Éditeur (same as the
// other Org catalogs); bind/unbind is an Operation-level write, gated to the
// Operation's Admin/Éditeur. The read side — resolving `nodeId → active binding` on a
// report — is `tracker.reportByNode`, not here.

// Registry rows carry a UNIQUE (organizationId, nodeId); pre-check so a duplicate node
// id fails with a clear message instead of a raw constraint violation.
async function assertNodeIdFree(organizationId: string, nodeId: string, exceptId?: string) {
	const [clash] = await db
		.select({ id: organizationTrackers.id })
		.from(organizationTrackers)
		.where(
			and(
				eq(organizationTrackers.organizationId, organizationId),
				eq(organizationTrackers.nodeId, nodeId),
			),
		)
	if (clash && clash.id !== exceptId) {
		throw new TRPCError({
			code: 'CONFLICT',
			message: `A device with node id "${nodeId}" already exists in this Organization.`,
		})
	}
}

export const organizationTrackerRouter = router({
	list: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(z.array(organizationTrackerWithStatusSchema))
		.query(async ({ ctx, input }) => {
			// Read is open to any member (the panel is shown to all roles; management
			// buttons are separately gated by canManage) — matches the other Org catalogs.
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN', 'EDITOR', 'MEMBER'])
			const rows = await db
				.select()
				.from(organizationTrackers)
				.where(eq(organizationTrackers.organizationId, input.organizationId))
				.orderBy(desc(organizationTrackers.createdAt))
			// Resolve each device's status server-side (freshness + battery), so the
			// client gets the tier, never the raw thresholds.
			const config = readTrackerFreshnessConfig()
			const nowMs = Date.now()
			return rows.map((row) => ({
				...row,
				status: deriveOrganizationTrackerStatus({
					lastSeenAt: row.lastSeenAt,
					lastBatteryLevel: row.lastBatteryLevel,
					nowMs,
					config,
				}),
			}))
		}),

	create: protectedProcedure
		.input(createOrganizationTrackerInputSchema)
		.output(organizationTrackerSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['EDITOR', 'ADMIN'])
			await assertNodeIdFree(input.organizationId, input.nodeId)

			const id = generateId()
			return insertReturning(
				db
					.insert(organizationTrackers)
					.values({
						id,
						organizationId: input.organizationId,
						// Only meshtastic is provisioned today; the column reuses tracker_kind.
						kind: 'meshtastic',
						mode: input.mode,
						nodeId: input.nodeId,
						label: input.label,
					})
					.returning(),
			)
		}),

	update: protectedProcedure
		.input(updateOrganizationTrackerInputSchema)
		.output(organizationTrackerSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(organizationTrackers)
				.where(eq(organizationTrackers.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOrgRole(ctx.session, existing.organizationId, ['EDITOR', 'ADMIN'])
			if (input.nodeId !== existing.nodeId) {
				await assertNodeIdFree(existing.organizationId, input.nodeId, input.id)
			}

			await db
				.update(organizationTrackers)
				.set({ nodeId: input.nodeId, mode: input.mode, label: input.label })
				.where(eq(organizationTrackers.id, input.id))
			const [row] = await db
				.select()
				.from(organizationTrackers)
				.where(eq(organizationTrackers.id, input.id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return row
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(organizationTrackers)
				.where(eq(organizationTrackers.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOrgRole(ctx.session, existing.organizationId, ['EDITOR', 'ADMIN'])
			// The binding rows' `organizationTrackerId` is `set null` on delete (schema), so
			// past position history survives the device's removal.
			await db.delete(organizationTrackers).where(eq(organizationTrackers.id, input.id))
		}),

	// Bind a registry device to a Moyen for one Operation — a `trackers` row. Gated on the
	// Operation (this is an operation-level affectation), and the Moyen must belong to it.
	bind: protectedProcedure
		.input(bindOrganizationTrackerInputSchema)
		.output(z.object({ trackerId: z.string().uuid() }))
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['EDITOR', 'ADMIN'])

			const [operation] = await db
				.select()
				.from(operations)
				.where(eq(operations.id, input.operationId))
			if (!operation) throw new TRPCError({ code: 'NOT_FOUND', message: 'Operation not found' })
			if (operation.status === 'CLOSED') {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot bind to a closed Operation.' })
			}

			const [asset] = await db.select().from(assets).where(eq(assets.id, input.assetId))
			if (!asset || asset.operationId !== input.operationId) {
				throw new TRPCError({
					code: 'BAD_REQUEST',
					message: 'The Moyen does not belong to this Operation.',
				})
			}
			// Organization of the device, and the live binding it may still carry.
			const device = await claimDeviceForBinding(ctx.session, input.organizationTrackerId)

			const trackerId = generateId()
			await db.insert(trackers).values({
				id: trackerId,
				operationId: input.operationId,
				kind: 'meshtastic',
				label: device.label,
				// meshtastic bindings carry no secret (resolved by nodeId); the
				// schema CHECK allows a null secret_hash only for this kind.
				organizationTrackerId: device.id,
				assetId: input.assetId,
			})
			return { trackerId }
		}),

	// End a binding (unassign / reassignment). Stamps `endedAt` rather than deleting the
	// row, so the device's affectation history keeps this binding as a past entry
	// (history = successive bindings). Idempotent: re-ending is a no-op.
	unbind: protectedProcedure
		.input(z.object({ trackerId: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [binding] = await db.select().from(trackers).where(eq(trackers.id, input.trackerId))
			if (!binding) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOperationRole(ctx.session, binding.operationId, ['EDITOR', 'ADMIN'])
			if (!binding.endedAt) {
				await db
					.update(trackers)
					.set({ endedAt: new Date() })
					.where(eq(trackers.id, input.trackerId))
			}
		}),

	// The device's affectation history — its successive bindings, most recent first. A
	// binding whose Operation is not CLOSED is still live (see the ADR's active-binding note).
	bindingHistory: protectedProcedure
		.input(z.object({ organizationTrackerId: z.string().uuid() }))
		.output(z.array(organizationTrackerBindingSchema))
		.query(async ({ ctx, input }) => {
			const [device] = await db
				.select()
				.from(organizationTrackers)
				.where(eq(organizationTrackers.id, input.organizationTrackerId))
			if (!device) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOrgRole(ctx.session, device.organizationId, ['ADMIN', 'EDITOR', 'MEMBER'])

			const rows = await db
				.select({
					trackerId: trackers.id,
					operationId: operations.id,
					operationName: operations.name,
					operationStatus: operations.status,
					assetId: assets.id,
					assetName: assets.name,
					boundAt: trackers.createdAt,
					endedAt: trackers.endedAt,
				})
				.from(trackers)
				.innerJoin(operations, eq(trackers.operationId, operations.id))
				.innerJoin(assets, eq(trackers.assetId, assets.id))
				.where(eq(trackers.organizationTrackerId, input.organizationTrackerId))
				.orderBy(desc(trackers.createdAt))
			return rows.map((row) => ({ ...row, organizationTrackerId: input.organizationTrackerId }))
		}),
})
