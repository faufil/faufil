import {
	and,
	connectors,
	db,
	eq,
	isNotNull,
	isNull,
	organizationTrackers,
	trackers,
} from '@faufil/db'
import {
	type CreateOrganizationTrackerInput,
	type UpdateOrganizationTrackerInput,
	connectorTypeDefinition,
	generateId,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { requireOrgRole } from './authorization'
import { insertReturning } from './db-helpers'
import type { Context } from './trpc-context'

type Session = NonNullable<Context['session']>
type RegistryRow = typeof organizationTrackers.$inferSelect
type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// The device registry writes of `organizationTracker`. A device is either
// Meshtastic (`kind: meshtastic`, a `mode`, unique per Organization) or enrolled through a
// Connector (`kind: external_api`, no mode, unique per Connector: the same identifier can
// sit in two Connectors, for example two Traccar servers).

// Pre-check so a duplicate fails with a clear message instead of a raw constraint violation.
async function assertNodeIdFree(device: {
	organizationId: string
	connectorId: string | null
	nodeId: string
	exceptId?: string
}) {
	const scope = device.connectorId
		? eq(organizationTrackers.connectorId, device.connectorId)
		: and(
				eq(organizationTrackers.organizationId, device.organizationId),
				isNull(organizationTrackers.connectorId),
			)
	const [clash] = await db
		.select({ id: organizationTrackers.id })
		.from(organizationTrackers)
		.where(and(scope, eq(organizationTrackers.nodeId, device.nodeId)))
	if (clash && clash.id !== device.exceptId) {
		throw new TRPCError({
			code: 'CONFLICT',
			message: `A device with node id "${device.nodeId}" already exists here.`,
		})
	}
}

// The Connector a new device enrolls in: it must belong to the same Organization.
async function connectorOf(organizationId: string, connectorId: string) {
	const [connector] = await db
		.select()
		.from(connectors)
		.where(and(eq(connectors.id, connectorId), eq(connectors.organizationId, organizationId)))
	if (!connector) throw new TRPCError({ code: 'NOT_FOUND', message: 'Connector not found' })
	return connector
}

async function deviceValues(input: CreateOrganizationTrackerInput) {
	if (input.connectorId) {
		const connector = await connectorOf(input.organizationId, input.connectorId)
		const definition = connectorTypeDefinition(connector.type)
		return {
			kind: 'external_api' as const,
			mode: null,
			connectorId: connector.id,
			reportIntervalSeconds:
				input.reportIntervalSeconds ?? definition?.defaultReportIntervalSeconds ?? null,
		}
	}
	if (!input.mode) {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'A Meshtastic device needs a mode.' })
	}
	return {
		kind: 'meshtastic' as const,
		mode: input.mode,
		connectorId: null,
		reportIntervalSeconds: input.reportIntervalSeconds ?? null,
	}
}

export async function createRegistryDevice(
	session: Session,
	input: CreateOrganizationTrackerInput,
): Promise<RegistryRow> {
	await requireOrgRole(session, input.organizationId, ['EDITOR', 'ADMIN'])
	const values = await deviceValues(input)
	await assertNodeIdFree({ ...input, connectorId: values.connectorId })
	return insertReturning(
		db
			.insert(organizationTrackers)
			.values({
				id: generateId(),
				organizationId: input.organizationId,
				nodeId: input.nodeId,
				label: input.label,
				...values,
			})
			.returning(),
	)
}

export async function updateRegistryDevice(
	session: Session,
	input: UpdateOrganizationTrackerInput,
): Promise<RegistryRow> {
	const [existing] = await db
		.select()
		.from(organizationTrackers)
		.where(eq(organizationTrackers.id, input.id))
	if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
	await requireOrgRole(session, existing.organizationId, ['EDITOR', 'ADMIN'])
	if (input.nodeId !== existing.nodeId) {
		await assertNodeIdFree({ ...existing, nodeId: input.nodeId, exceptId: existing.id })
	}
	const [row] = await db
		.update(organizationTrackers)
		.set({
			nodeId: input.nodeId,
			label: input.label,
			// A Connector's device has no mode; a Meshtastic one keeps its own when omitted.
			mode: existing.connectorId ? null : (input.mode ?? existing.mode),
			reportIntervalSeconds: input.reportIntervalSeconds ?? existing.reportIntervalSeconds,
		})
		.where(eq(organizationTrackers.id, input.id))
		.returning()
	if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
	return row
}

// Whether a Moyen carries a live registry device binding. A temporary Moyen left
// by its last person stays when it does: the device still gives it a position.
export async function carriesLiveDevice(tx: DbTransaction, assetId: string): Promise<boolean> {
	const [binding] = await tx
		.select({ id: trackers.id })
		.from(trackers)
		.where(
			and(
				eq(trackers.assetId, assetId),
				isNotNull(trackers.organizationTrackerId),
				isNull(trackers.endedAt),
			),
		)
		.limit(1)
	return binding !== undefined
}
