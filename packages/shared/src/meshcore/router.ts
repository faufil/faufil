// MeshCore on the server: the Organization's Connector settings, the Opération's network and
// channel, and the beacons the phones declare.
import {
	and,
	db,
	eq,
	linkedBeacons,
	meshcoreConnectorSettings,
	operationMembers,
	users,
} from '@faufil/db'
import { generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationMembership, requireOperationRole, requireOrgRole } from '../authorization'
import { logOrganizationAuditEvent } from '../organization-audit-log'
import { canStoreSecrets } from '../secret-box'
import { logSystemEvent } from '../system-journal'
import { protectedProcedure, router } from '../trpc'
import {
	meshcoreConnectorOf,
	operationMeshcoreSettings,
	rotateChannel,
	setOperationNetwork,
	statusAndConnectorOf,
} from './channel'
import { meshcoreReplyProcedures } from './reply-router'
import {
	declareLinkedBeaconInputSchema,
	linkedBeaconSchema,
	meshcoreConnectorSettingsSchema,
	operationMeshcoreSettingsSchema,
	setOperationNetworkInputSchema,
	updateMeshcoreConnectorSettingsInputSchema,
} from './schemas'

const NETWORK_LABEL = { own: 'Entre nos balises', public: 'Réseau public' } as const

async function requireConnector(organizationId: string) {
	const connector = await meshcoreConnectorOf(organizationId)
	if (!connector) throw new TRPCError({ code: 'NOT_FOUND', message: 'MESHCORE_CONNECTOR_MISSING' })
	return connector
}

// The network and the channel are not changed once the Opération is closed.
async function requireOpenOperation(operationId: string) {
	const facts = await statusAndConnectorOf(operationId)
	if (facts.status === 'CLOSED') {
		throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'OPERATION_CLOSED' })
	}
	return facts
}

function journalSettingsChange(operationId: string, actorId: string, description: string) {
	logSystemEvent({
		operationId,
		actorId,
		code: 'OPERATION_SETTINGS_CHANGED',
		description,
		visibility: 'OPERATION',
	})
}

export const meshcoreRouter = router({
	...meshcoreReplyProcedures,
	connectorSettings: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(meshcoreConnectorSettingsSchema.nullable())
		.query(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN', 'EDITOR'])
			const connector = await meshcoreConnectorOf(input.organizationId)
			if (!connector) return null
			const { id, ...settings } = connector
			return meshcoreConnectorSettingsSchema.parse({ connectorId: id, ...settings })
		}),

	updateConnectorSettings: protectedProcedure
		.input(updateMeshcoreConnectorSettingsInputSchema)
		.output(meshcoreConnectorSettingsSchema)
		.mutation(async ({ ctx, input }) => {
			const { organizationId, ...values } = input
			await requireOrgRole(ctx.session, organizationId, ['ADMIN'])
			const connector = await requireConnector(organizationId)
			await db
				.insert(meshcoreConnectorSettings)
				.values({ connectorId: connector.id, ...values })
				.onConflictDoUpdate({
					target: meshcoreConnectorSettings.connectorId,
					set: { ...values, updatedAt: new Date() },
				})
			await logOrganizationAuditEvent({
				organizationId,
				actorUserId: ctx.session.user.id,
				action: 'CONNECTOR_SETTINGS_CHANGED',
				description: `Réglages du Connecteur MeshCore : position toutes les ${values.positionIntervalSeconds / 60} min`,
			})
			return { connectorId: connector.id, enabled: connector.enabled, ...values }
		}),

	operationSettings: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(operationMeshcoreSettingsSchema)
		.query(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN', 'EDITOR'])
			return operationMeshcoreSettings(input.operationId)
		}),

	setNetwork: protectedProcedure
		.input(setOperationNetworkInputSchema)
		.output(operationMeshcoreSettingsSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN'])
			await requireOpenOperation(input.operationId)
			const before = await operationMeshcoreSettings(input.operationId)
			const meshcoreRegion = input.meshcoreRegion ?? before.meshcoreRegion
			await setOperationNetwork(input.operationId, { network: input.network, meshcoreRegion })
			const after = await operationMeshcoreSettings(input.operationId)
			if (before.network !== after.network || before.meshcoreRegion !== after.meshcoreRegion) {
				const region = after.network === 'public' ? ` (région ${after.meshcoreRegion})` : ''
				const label = `Réseau des balises : ${NETWORK_LABEL[after.network]}${region}`
				journalSettingsChange(input.operationId, ctx.session.user.id, label)
			}
			return after
		}),

	// « Changer le canal »: whoever had the old key no longer reads what follows.
	rotateChannel: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(operationMeshcoreSettingsSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN'])
			const { connector } = await requireOpenOperation(input.operationId)
			if (!connector?.enabled) {
				throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'MESHCORE_CONNECTOR_OFF' })
			}
			if (!canStoreSecrets()) {
				throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'NO_DATA_ENCRYPTION_KEY' })
			}
			await rotateChannel(input.operationId)
			journalSettingsChange(input.operationId, ctx.session.user.id, 'Canal des balises changé')
			return operationMeshcoreSettings(input.operationId)
		}),

	// The phone's beacon: one row per person and per phone, replaced at each declaration.
	declareBeacon: protectedProcedure
		.input(declareLinkedBeaconInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const { phoneId, ...state } = input
			const values = { ...state, updatedAt: new Date() }
			await db
				.insert(linkedBeacons)
				.values({ id: generateId(), userId: ctx.session.user.id, phoneId, ...values })
				.onConflictDoUpdate({ target: [linkedBeacons.userId, linkedBeacons.phoneId], set: values })
		}),

	removeBeacon: protectedProcedure
		.input(z.object({ phoneId: z.string().min(1).max(200) }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await db
				.delete(linkedBeacons)
				.where(
					and(
						eq(linkedBeacons.userId, ctx.session.user.id),
						eq(linkedBeacons.phoneId, input.phoneId),
					),
				)
		}),

	// Admins and Éditeurs read every beacon of the Opération, a Membre only her own.
	listBeacons: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(linkedBeaconSchema))
		.query(async ({ ctx, input }) => {
			const { role } = await requireOperationMembership(ctx.session, input.operationId)
			const seesAll = role === 'ADMIN' || role === 'EDITOR'
			return (
				db
					.select({
						userId: linkedBeacons.userId,
						userName: users.name,
						type: linkedBeacons.type,
						name: linkedBeacons.name,
						model: linkedBeacons.model,
						firmwareVersion: linkedBeacons.firmwareVersion,
						batteryPercent: linkedBeacons.batteryPercent,
						channelOk: linkedBeacons.channelOk,
						connected: linkedBeacons.connected,
						reportedAt: linkedBeacons.reportedAt,
					})
					.from(linkedBeacons)
					.innerJoin(users, eq(users.id, linkedBeacons.userId))
					// A person who left the Opération no longer counts, her row stays until her phone
					// declares or removes it.
					.innerJoin(
						operationMembers,
						and(
							eq(operationMembers.operationId, linkedBeacons.operationId),
							eq(operationMembers.userId, linkedBeacons.userId),
						),
					)
					.where(
						and(
							eq(linkedBeacons.operationId, input.operationId),
							seesAll ? undefined : eq(linkedBeacons.userId, ctx.session.user.id),
						),
					)
					.orderBy(users.name)
			)
		}),
})
