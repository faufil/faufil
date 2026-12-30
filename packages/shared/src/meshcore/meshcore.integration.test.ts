// The MeshCore Connector, the Opération's network and channel, the channel in the App
// Terrain's mission context, and the beacons the phones declare.
import { randomBytes } from 'node:crypto'

import {
	and,
	db,
	eq,
	linkedBeacons,
	logEntries,
	operationMembers,
	operationMeshcoreChannels,
	organizationAuditLog,
	pool,
	sql,
	users,
} from '@faufil/db'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	createParticipatingOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { addOperationMember, callerWithRole } from '../testing/sms-fixture'
import type { Context } from '../trpc-context'

const DATA_KEY = randomBytes(32).toString('base64')

beforeEach(() => {
	process.env.DATA_ENCRYPTION_KEY = DATA_KEY
})

afterAll(async () => {
	await pool.end()
})

async function setUp({ connector = true } = {}) {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	const admin = createCaller(adminCtx)
	await admin.operation.update({ id: operation.id, status: 'ACTIVE' })
	const crew = await signUpAndAuthenticate()
	await addOperationMember(operation.id, crew.userId, org.id, 'MEMBER')
	await admin.assignment.assign({
		operationId: operation.id,
		userId: crew.userId,
		assetId: asset.id,
	})
	const created = connector
		? await admin.connector.create({ organizationId: org.id, type: 'meshcore', name: 'Balises' })
		: null
	const channelOf = async (ctx: Context = crew.ctx) =>
		(await createCaller(ctx).field.missionContext({ operationId: operation.id })).meshcore
	return { admin, adminCtx, org, operation, asset, crew, created, channelOf }
}

describe('meshcore Connector', () => {
	it('has no key, one per Organization, and keeps its rhythm above 2 minutes', async () => {
		const { admin, org, created } = await setUp()
		expect(created?.key).toBeNull()
		await expect(
			admin.connector.create({ organizationId: org.id, type: 'meshcore', name: 'Encore' }),
		).rejects.toMatchObject({ code: 'CONFLICT' })
		await expect(
			admin.connector.regenerateKey({ id: created?.connector.id ?? '' }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })

		expect(await admin.meshcore.connectorSettings({ organizationId: org.id })).toMatchObject({
			worldRegion: 'europe',
			positionIntervalSeconds: 300,
		})
		const update = { organizationId: org.id, worldRegion: 'europe' as const }
		await expect(
			admin.meshcore.updateConnectorSettings({ ...update, positionIntervalSeconds: 60 }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		await admin.meshcore.updateConnectorSettings({ ...update, positionIntervalSeconds: 120 })
		expect(await admin.meshcore.connectorSettings({ organizationId: org.id })).toMatchObject({
			positionIntervalSeconds: 120,
		})
	})
})

describe('network and channel changes', () => {
	it('are refused once the Opération is closed, and the channel needs the Connector on', async () => {
		const { admin, operation, created } = await setUp()
		const target = { operationId: operation.id }
		await admin.connector.setEnabled({ id: created?.connector.id ?? '', enabled: false })
		await expect(admin.meshcore.rotateChannel(target)).rejects.toMatchObject({
			code: 'PRECONDITION_FAILED',
		})
		await admin.operation.update({ id: operation.id, status: 'CLOSED' })
		await expect(admin.meshcore.setNetwork({ ...target, network: 'public' })).rejects.toMatchObject(
			{
				code: 'PRECONDITION_FAILED',
			},
		)
	})

	it('cannot start without the instance data key', async () => {
		const { admin, org } = await setUp({ connector: false })
		process.env.DATA_ENCRYPTION_KEY = ''
		await expect(
			admin.connector.create({ organizationId: org.id, type: 'meshcore', name: 'Balises' }),
		).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' })
	})
})

describe('channel in the mission context', () => {
	it('gives a person assigned to the Opération the same channel at each call', async () => {
		const { channelOf } = await setUp()
		const first = await channelOf()
		expect(first).toMatchObject({
			network: 'own',
			radio: { frequencyKhz: 869_495, bandwidthHz: 62_500, spreadingFactor: 8, relay: true },
			meshcoreRegion: null,
			positionIntervalSeconds: 300,
		})
		expect(Buffer.from(first?.channelKey ?? '', 'base64')).toHaveLength(16)
		expect(await channelOf()).toEqual(first)
	})

	it('follows the public network: relay off, region fr, 15 minutes at least', async () => {
		const { admin, operation, channelOf } = await setUp()
		await admin.meshcore.setNetwork({ operationId: operation.id, network: 'public' })
		expect(await channelOf()).toMatchObject({
			network: 'public',
			radio: { frequencyKhz: 869_618, relay: false },
			meshcoreRegion: 'fr',
			positionIntervalSeconds: 900,
		})
	})

	it('gives a new key once the Admin changes the channel, and only the Admin can', async () => {
		const { admin, org, operation, channelOf } = await setUp()
		const before = await channelOf()
		const editor = await callerWithRole(operation.id, org.id, 'EDITOR')
		await expect(
			editor.meshcore.rotateChannel({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(
			editor.meshcore.setNetwork({ operationId: operation.id, network: 'public' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await admin.meshcore.rotateChannel({ operationId: operation.id })
		expect((await channelOf())?.channelKey).not.toBe(before?.channelKey)
	})

	it('is not given without the Connector enabled, once closed, or without a data key', async () => {
		const { admin, operation, created, channelOf } = await setUp()
		const id = created?.connector.id ?? ''
		await admin.connector.setEnabled({ id, enabled: false })
		expect(await channelOf()).toBeNull()
		await admin.connector.setEnabled({ id, enabled: true })
		process.env.DATA_ENCRYPTION_KEY = ''
		expect(await channelOf()).toBeNull()
		process.env.DATA_ENCRYPTION_KEY = DATA_KEY
		expect(await channelOf()).not.toBeNull()
		await admin.operation.update({ id: operation.id, status: 'CLOSED' })
		expect(await channelOf()).toBeNull()
	})

	it('is refused to a person not assigned, to another Organization, and to an Application', async () => {
		const { org, adminCtx, operation, crew, channelOf } = await setUp()
		const unassigned = await signUpAndAuthenticate()
		await addOperationMember(operation.id, unassigned.userId, org.id, 'MEMBER')
		expect(await channelOf(unassigned.ctx)).toBeNull()

		const otherOrg = await createOrganizationAs(adminCtx)
		const outsider = await signUpAndAuthenticate()
		await addOperationMember(operation.id, outsider.userId, otherOrg.id, 'ADMIN')
		expect(await channelOf(outsider.ctx)).toBeNull()

		expect(await channelOf({ ...crew.ctx, application: { clientId: 'test-app' } })).toBeNull()
		expect(await channelOf({ ...crew.ctx, origin: 'mcp' })).toBeNull()
		expect(await channelOf({ ...crew.ctx, agent: { recordRefusal: async () => {} } })).toBeNull()
		expect(await channelOf()).not.toBeNull()
	})

	it("counts the owning Organization's Connector in a shared Opération", async () => {
		const { admin, adminCtx, org, operation, channelOf } = await setUp({ connector: false })
		const guest = await createParticipatingOrganizationAs(adminCtx, operation.id)
		await admin.connector.create({ organizationId: guest.id, type: 'meshcore', name: 'Invitée' })
		expect(await channelOf()).toBeNull()
		await admin.connector.create({ organizationId: org.id, type: 'meshcore', name: 'Propriétaire' })
		expect(await channelOf()).not.toBeNull()
	})

	it('keeps the key out of the Journal, the register and the stored row', async () => {
		const { admin, org, operation, channelOf } = await setUp()
		await admin.meshcore.setNetwork({ operationId: operation.id, network: 'public' })
		await admin.meshcore.rotateChannel({ operationId: operation.id })
		const key = (await channelOf())?.channelKey ?? ''
		const hex = Buffer.from(key, 'base64').toString('hex')
		expect(key).not.toBe('')

		const journal = await db
			.select({ text: sql<string>`row_to_json(${logEntries})::text` })
			.from(logEntries)
			.where(eq(logEntries.operationId, operation.id))
		expect(journal.map((row) => row.text).join('\n')).toContain('Canal des balises changé')
		const register = await db
			.select({ text: sql<string>`row_to_json(${organizationAuditLog})::text` })
			.from(organizationAuditLog)
			.where(eq(organizationAuditLog.organizationId, org.id))
		const stored = await db
			.select({ text: sql<string>`row_to_json(${operationMeshcoreChannels})::text` })
			.from(operationMeshcoreChannels)
		for (const text of [...journal, ...register, ...stored].map((row) => row.text)) {
			expect(text).not.toContain(key)
			expect(text).not.toContain(hex)
		}
		const settings = await admin.meshcore.operationSettings({ operationId: operation.id })
		expect(JSON.stringify(settings)).not.toContain(key)
	})
})

describe('linked beacons', () => {
	const beacon = (operationId: string, overrides: Record<string, unknown> = {}) => ({
		operationId,
		phoneId: 'phone-1',
		type: 'meshcore' as const,
		name: 'Balise A',
		model: 'Heltec V3',
		firmwareVersion: '1.9.0',
		batteryPercent: 80,
		channelOk: true,
		connected: true,
		// The ISO string the phone sends: the input must coerce it.
		reportedAt: new Date().toISOString() as unknown as Date,
		...overrides,
	})

	it('keeps one per person and phone, read by Admins, a Membre seeing only her own', async () => {
		const { admin, org, operation, crew } = await setUp()
		const me = createCaller(crew.ctx)
		await me.meshcore.declareBeacon(beacon(operation.id))
		await me.meshcore.declareBeacon(beacon(operation.id, { batteryPercent: 70, connected: false }))
		const other = await callerWithRole(operation.id, org.id, 'MEMBER')
		await other.meshcore.declareBeacon(beacon(operation.id, { name: 'Balise B' }))

		const all = await admin.meshcore.listBeacons({ operationId: operation.id })
		expect(all.map((row) => row.name).sort()).toEqual(['Balise A', 'Balise B'])
		expect(all.find((row) => row.name === 'Balise A')).toMatchObject({
			batteryPercent: 70,
			connected: false,
		})
		const mine = await me.meshcore.listBeacons({ operationId: operation.id })
		expect(mine.map((row) => row.name)).toEqual(['Balise A'])

		await me.meshcore.removeBeacon({ phoneId: 'phone-1' })
		const left = await admin.meshcore.listBeacons({ operationId: operation.id })
		expect(left.map((row) => row.name)).toEqual(['Balise B'])
	})

	it('follows the phone to its new Opération, and leaves the list of a person who left', async () => {
		const { admin, adminCtx, org, operation, crew } = await setUp()
		const me = createCaller(crew.ctx)
		await me.meshcore.declareBeacon(beacon(operation.id))
		const next = await createOperationWithAssetAs(adminCtx, org.id)
		await addOperationMember(next.operation.id, crew.userId, org.id, 'MEMBER')
		await me.meshcore.declareBeacon(beacon(next.operation.id))
		expect(await admin.meshcore.listBeacons({ operationId: operation.id })).toEqual([])
		expect(await admin.meshcore.listBeacons({ operationId: next.operation.id })).toHaveLength(1)

		await db
			.delete(operationMembers)
			.where(
				and(
					eq(operationMembers.operationId, next.operation.id),
					eq(operationMembers.userId, crew.userId),
				),
			)
		expect(await admin.meshcore.listBeacons({ operationId: next.operation.id })).toEqual([])
	})

	it('is refused outside the Opération and goes with the account', async () => {
		const { operation, crew } = await setUp()
		const stranger = await signUpAndAuthenticate()
		await expect(
			createCaller(stranger.ctx).meshcore.declareBeacon(beacon(operation.id)),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await createCaller(crew.ctx).meshcore.declareBeacon(beacon(operation.id))
		await db.delete(users).where(eq(users.id, crew.userId))
		const rows = await db.select().from(linkedBeacons).where(eq(linkedBeacons.userId, crew.userId))
		expect(rows).toEqual([])
	})
})
