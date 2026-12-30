// An Opération's MeshCore network and private channel, and what the App Terrain receives of
// them. The Connector that counts is the owning Organization's, even when the Opération is
// shared. The channel key is only ever decrypted for the mission context; it never enters a
// Journal, the Organization's register or a log line.
import { randomBytes } from 'node:crypto'

import {
	and,
	connectors,
	db,
	eq,
	isNull,
	meshcoreConnectorSettings,
	operationMeshcoreChannels,
	operations,
} from '@faufil/db'
import {
	CHANNEL_NAME_PREFIX,
	CHANNEL_SECRET_BYTES,
	DEFAULT_MESHCORE_REGION,
	DEFAULT_OPERATION_NETWORK,
	type OperationNetwork,
	POSITION_INTERVAL_SECONDS,
	WORLD_REGIONS,
	operationNetwork,
	positionIntervalFor,
} from '@faufil/meshcore'

import { canStoreSecrets, openSecret, sealSecret } from '../secret-box'
import type { Context } from '../trpc-context'
import type { MeshcoreMissionContext, OperationMeshcoreSettings } from './schemas'

export async function meshcoreConnectorOf(organizationId: string) {
	const [row] = await db
		.select({
			id: connectors.id,
			enabled: connectors.enabled,
			worldRegion: meshcoreConnectorSettings.worldRegion,
			positionIntervalSeconds: meshcoreConnectorSettings.positionIntervalSeconds,
		})
		.from(connectors)
		.leftJoin(meshcoreConnectorSettings, eq(meshcoreConnectorSettings.connectorId, connectors.id))
		.where(and(eq(connectors.organizationId, organizationId), eq(connectors.type, 'meshcore')))
	if (!row) return null
	return {
		id: row.id,
		enabled: row.enabled,
		worldRegion: row.worldRegion ?? WORLD_REGIONS[0],
		positionIntervalSeconds: row.positionIntervalSeconds ?? POSITION_INTERVAL_SECONDS.default,
	}
}

// The Opération's status and its owning Organization's Connector, the one that counts.
export async function statusAndConnectorOf(operationId: string) {
	const [operation] = await db
		.select({ status: operations.status, ownerId: operations.owningOrganizationId })
		.from(operations)
		.where(eq(operations.id, operationId))
	const connector = operation?.ownerId ? await meshcoreConnectorOf(operation.ownerId) : null
	return { status: operation?.status ?? null, connector }
}

async function channelRow(operationId: string) {
	const [row] = await db
		.select()
		.from(operationMeshcoreChannels)
		.where(eq(operationMeshcoreChannels.operationId, operationId))
	return row
}

// A new name and key. `ifMissing`: only when the Opération has none yet, so two phones asking
// at once end with the same channel (the second update finds the key already there).
async function writeChannel(operationId: string, ifMissing: boolean): Promise<void> {
	await db.insert(operationMeshcoreChannels).values({ operationId }).onConflictDoNothing()
	const ofOperation = eq(operationMeshcoreChannels.operationId, operationId)
	const missing = isNull(operationMeshcoreChannels.channelKeyEncrypted)
	await db
		.update(operationMeshcoreChannels)
		.set({
			channelName: `${CHANNEL_NAME_PREFIX}${randomBytes(4).toString('hex')}`,
			channelKeyEncrypted: sealSecret(randomBytes(CHANNEL_SECRET_BYTES)),
			channelCreatedAt: new Date(),
			updatedAt: new Date(),
		})
		.where(ifMissing ? and(ofOperation, missing) : ofOperation)
}

// « Changer le canal »: the phones get the new key at their next connection.
export const rotateChannel = (operationId: string) => writeChannel(operationId, false)

export async function setOperationNetwork(
	operationId: string,
	values: { network: OperationNetwork; meshcoreRegion: string },
): Promise<void> {
	await db
		.insert(operationMeshcoreChannels)
		.values({ operationId, ...values })
		.onConflictDoUpdate({
			target: operationMeshcoreChannels.operationId,
			set: { ...values, updatedAt: new Date() },
		})
}

// What the Coordination reads: never the key.
export async function operationMeshcoreSettings(
	operationId: string,
): Promise<OperationMeshcoreSettings> {
	const [facts, row] = await Promise.all([
		statusAndConnectorOf(operationId),
		channelRow(operationId),
	])
	const network = row?.network ?? DEFAULT_OPERATION_NETWORK
	const interval = facts.connector?.positionIntervalSeconds ?? POSITION_INTERVAL_SECONDS.default
	return {
		connectorEnabled: facts.connector?.enabled ?? false,
		secretsAvailable: canStoreSecrets(),
		network,
		meshcoreRegion: row?.meshcoreRegion ?? DEFAULT_MESHCORE_REGION,
		positionIntervalSeconds: positionIntervalFor(network, interval),
		channelName: row?.channelName ?? null,
		channelCreatedAt: row?.channelCreatedAt ?? null,
	}
}

// The channel for the App Terrain. Null when the owning Organization has no enabled
// Connector, the Opération is closed, or the instance has no data key.
export async function meshcoreMissionContext(
	operationId: string,
): Promise<MeshcoreMissionContext | null> {
	const facts = await statusAndConnectorOf(operationId)
	const closed = facts.status === null || facts.status === 'CLOSED'
	if (!facts.connector?.enabled || closed || !canStoreSecrets()) return null
	await writeChannel(operationId, true)
	const row = await channelRow(operationId)
	const key = row?.channelKeyEncrypted ? openSecret(row.channelKeyEncrypted) : null
	if (!row?.channelName || !key) return null
	const { network } = row
	const { radio, region } = operationNetwork(network)
	return {
		channelName: row.channelName,
		channelKey: Buffer.from(key).toString('base64'),
		network,
		radio,
		meshcoreRegion: region === null ? null : row.meshcoreRegion,
		positionIntervalSeconds: positionIntervalFor(network, facts.connector.positionIntervalSeconds),
	}
}

// The mission context's `meshcore`: for a person with a current Affectation in the Opération,
// calling from her phone. Never for an Agent, the MCP server or an Application: the key reads
// every position of the Opération.
export async function missionMeshcore(
	ctx: Context,
	operationId: string,
	hasAssignment: boolean,
): Promise<MeshcoreMissionContext | null> {
	if (!hasAssignment || ctx.agent || ctx.application || ctx.origin === 'mcp') return null
	return meshcoreMissionContext(operationId)
}
