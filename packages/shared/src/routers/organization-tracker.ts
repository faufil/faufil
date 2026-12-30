import { assets, db, desc, eq, operations, organizationTrackers, trackers } from '@faufil/db'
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
import { claimDeviceForBinding } from '../organization-tracker-bind'
import { createRegistryDevice, updateRegistryDevice } from '../organization-tracker-registry'
import { deriveOrganizationTrackerStatus, readTrackerFreshnessConfig } from '../tracker-freshness'
import { protectedProcedure, router } from '../trpc'

// The "Mes balises" registry: the durable, Organization-scoped list of
// physical Meshtastic devices, plus binding a device to a Moyen for the duration of an
// Operation. Registry CRUD is gated to the Organization's Admin/Éditeur (same as the
// other Org catalogs); bind/unbind is an Operation-level write, gated to the
// Operation's Admin/Éditeur. The read side — resolving `nodeId → active binding` on a
// report — is `tracker.reportByNode`, not here.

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
		.mutation(({ ctx, input }) => createRegistryDevice(ctx.session, input)),

	update: protectedProcedure
		.input(updateOrganizationTrackerInputSchema)
		.output(organizationTrackerSchema)
		.mutation(({ ctx, input }) => updateRegistryDevice(ctx.session, input)),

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
				// A Connector's device binds as `external_api`. Neither carries a secret
				// (resolved by its device id); the schema CHECK allows that.
				kind: device.kind === 'external_api' ? 'external_api' : 'meshtastic',
				label: device.label,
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
