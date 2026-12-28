import { generateId } from '@faufil/domain'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'

import { auth } from './auth'
import { db, pool } from './db'
import {
	assetStatusDefinitions,
	assetTypes,
	assets,
	operationMeshtasticChannels,
	operations,
	organizationTrackers,
	organizations,
	trackers,
} from './schema'

async function createOrganization() {
	const email = `org-tracker-${crypto.randomUUID()}@example.test`
	const signUpResult = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Tracker Test User' },
	})
	const authOrg = await auth.api.createOrganization({
		body: { name: 'Tracker Org', slug: crypto.randomUUID(), userId: signUpResult.user.id },
	})
	if (!authOrg) throw new Error('createOrganization returned null')
	const id = generateId()
	await db.insert(organizations).values({
		id,
		betterAuthOrganizationId: authOrg.id,
		name: 'Tracker Org',
		tag: `TR-${crypto.randomUUID()}`,
	})
	return id
}

async function createOperation(organizationId: string) {
	const id = generateId()
	await db
		.insert(operations)
		.values({ id, name: 'Tracker Test Op', owningOrganizationId: organizationId, type: 'REAL' })
	return id
}

// A minimal Asset to hang a `meshtastic` binding off of (trackers require exactly one
// of user_id / asset_id).
async function createAsset(organizationId: string, operationId: string) {
	const assetTypeId = generateId()
	await db
		.insert(assetTypes)
		.values({ id: assetTypeId, operationId, name: 'Véhicule', profile: 'vehicle', icon: 'Car' })
	const statusId = generateId()
	await db
		.insert(assetStatusDefinitions)
		.values({ id: statusId, operationId, label: 'active', color: '#00ff00' })
	const id = generateId()
	await db
		.insert(assets)
		.values({ id, name: 'Balise 1', assetTypeId, organizationId, operationId, statusId })
	return id
}

async function createOrgTracker(
	organizationId: string,
	overrides: Partial<{ nodeId: string }> = {},
) {
	const id = generateId()
	await db.insert(organizationTrackers).values({
		id,
		organizationId,
		kind: 'meshtastic',
		mode: 'private',
		nodeId: overrides.nodeId ?? `!node-${crypto.randomUUID()}`,
		label: 'Balise Alpha',
	})
	return id
}

describe('organization_trackers table', () => {
	it('round-trips a Meshtastic private node with a null health mirror until first report', async () => {
		const orgId = await createOrganization()
		const id = await createOrgTracker(orgId, { nodeId: '!abcd1234' })

		const [row] = await db
			.select()
			.from(organizationTrackers)
			.where(eq(organizationTrackers.id, id))
		expect(row?.organizationId).toBe(orgId)
		expect(row?.kind).toBe('meshtastic')
		expect(row?.mode).toBe('private')
		expect(row?.nodeId).toBe('!abcd1234')
		expect(row?.lastBatteryLevel).toBeNull()
		expect(row?.lastFirmwareVersion).toBeNull()
		expect(row?.lastSeenAt).toBeNull()
	})

	it('enforces unique (organizationId, nodeId), but allows the same nodeId in another Organization', async () => {
		const orgA = await createOrganization()
		const orgB = await createOrganization()
		await createOrgTracker(orgA, { nodeId: '!dup' })

		// Node already bound in this org → rejected.
		await expect(createOrgTracker(orgA, { nodeId: '!dup' })).rejects.toThrow()
		// Same node, different org → allowed (a node belongs to one Org's fleet).
		await expect(createOrgTracker(orgB, { nodeId: '!dup' })).resolves.toBeDefined()
	})

	it('cascade-deletes with its Organization', async () => {
		const orgId = await createOrganization()
		const id = await createOrgTracker(orgId)
		await db.delete(organizations).where(eq(organizations.id, orgId))
		const rows = await db.select().from(organizationTrackers).where(eq(organizationTrackers.id, id))
		expect(rows).toHaveLength(0)
	})
})

describe('trackers meshtastic binding', () => {
	it('allows a meshtastic binding to omit secret_hash (resolved by nodeId)', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)
		const assetId = await createAsset(orgId, operationId)
		const orgTrackerId = await createOrgTracker(orgId)

		const id = generateId()
		await db.insert(trackers).values({
			id,
			operationId,
			kind: 'meshtastic',
			label: 'Balise 1',
			secretHash: null,
			assetId,
			organizationTrackerId: orgTrackerId,
		})

		const [row] = await db.select().from(trackers).where(eq(trackers.id, id))
		expect(row?.secretHash).toBeNull()
		expect(row?.organizationTrackerId).toBe(orgTrackerId)
	})

	it('rejects a non-meshtastic tracker with a null secret_hash (CHECK)', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)
		const assetId = await createAsset(orgId, operationId)

		await expect(
			db.insert(trackers).values({
				id: generateId(),
				operationId,
				kind: 'fake',
				label: 'No secret',
				secretHash: null,
				assetId,
			}),
		).rejects.toThrow()
	})

	it('unbinds (set null) but keeps the tracker row when its registry device is deleted', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)
		const assetId = await createAsset(orgId, operationId)
		const orgTrackerId = await createOrgTracker(orgId)
		const id = generateId()
		await db.insert(trackers).values({
			id,
			operationId,
			kind: 'meshtastic',
			label: 'Balise 1',
			secretHash: null,
			assetId,
			organizationTrackerId: orgTrackerId,
		})

		await db.delete(organizationTrackers).where(eq(organizationTrackers.id, orgTrackerId))

		const [row] = await db.select().from(trackers).where(eq(trackers.id, id))
		expect(row).toBeDefined()
		expect(row?.organizationTrackerId).toBeNull()
	})
})

describe('operation_meshtastic_channels table', () => {
	it('round-trips and is 1:1 per Operation', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)

		const id = generateId()
		await db.insert(operationMeshtasticChannels).values({
			id,
			operationId,
			channelName: 'op-alpha',
			positionPsk: 'psk-position',
			messagesPsk: 'psk-messages',
		})

		const [row] = await db
			.select()
			.from(operationMeshtasticChannels)
			.where(eq(operationMeshtasticChannels.id, id))
		expect(row?.channelName).toBe('op-alpha')
		expect(row?.positionPsk).toBe('psk-position')

		// A second channel for the same Operation → unique violation.
		await expect(
			db.insert(operationMeshtasticChannels).values({
				id: generateId(),
				operationId,
				channelName: 'op-alpha-2',
				positionPsk: 'x',
				messagesPsk: 'y',
			}),
		).rejects.toThrow()
	})
})

afterAll(async () => {
	await pool.end()
})
