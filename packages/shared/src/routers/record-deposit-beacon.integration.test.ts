import { and, db, eq, logEntries, operationMembers, pool, smsRelayedRecords } from '@faufil/db'
import { INTERNET_ORIGIN, generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { setUpRelay, signedRecord } from '../testing/relay-fixture'
import { waitFor } from '../testing/router-harness'
import { minutesAgo, pauseMoyen } from '../testing/sms-fixture'

afterAll(async () => {
	await pool.end()
})

const BEACON = { kind: 'beacon' as const, connectorType: 'meshcore', hops: 2 }
const HERE = { lat: 44.68241, lon: 6.12345, accuracyMeters: 12 }
const THERE = { lat: 44.7, lon: 6.2, accuracyMeters: 30 }

async function statusesOf(setup: Awaited<ReturnType<typeof setUpRelay>>) {
	const statuses = await setup.admin.assetStatus.list({ operationId: setup.operation.id })
	const byCode = (code: string) => {
		const status = statuses.find((candidate) => candidate.code === code)
		if (!status) throw new Error(`status ${code} not seeded`)
		return status
	}
	return { busy: byCode('active'), available: byCode('available') }
}

const journalOf = (operationId: string) =>
	db.select().from(logEntries).where(eq(logEntries.operationId, operationId))

// A and B are out of reach of internet and SMS. Their beacons carry their records to C,
// whose phone has internet and deposits them.
describe('records heard by beacon', () => {
	it('C deposits A and B once, with the path, the relays and « via » C', async () => {
		const setup = await setUpRelay()
		const { operation, team, admin, a, b, c } = setup
		const op = operation.id
		const { busy } = await statusesOf(setup)
		const fromA = signedRecord(op, {
			userId: a.userId,
			assetId: a.asset.id,
			at: minutesAgo(4),
			position: HERE,
			message: 'Arrivés au refuge',
		})
		const fromB = signedRecord(op, {
			userId: b.userId,
			assetId: b.asset.id,
			at: new Date(), // A status older than the Moyen itself would only enter the Journal
			position: THERE,
			statusId: busy.id,
		})

		const first = await c.caller.sms.depositRecords({
			operationId: op,
			records: [fromA, fromB],
			channel: BEACON,
		})
		expect(first.map((entry) => entry.status)).toEqual(['accepted', 'accepted'])
		// The same records heard again by radio, and received by SMS: nothing more.
		const again = await c.caller.sms.depositRecords({
			operationId: op,
			records: [fromA, fromB],
			channel: { ...BEACON, hops: 0 },
		})
		const bySms = await b.caller.sms.depositRecords({ operationId: op, records: [fromA] })
		expect([...again, ...bySms].map((entry) => entry.status)).toEqual(['known', 'known', 'known'])
		const rows = await db
			.select()
			.from(smsRelayedRecords)
			.where(eq(smsRelayedRecords.operationId, op))
		expect(rows).toHaveLength(2)
		expect(rows.map((row) => [row.channel, row.connectorType, row.hops])).toEqual([
			['beacon', 'meshcore', 2],
			['beacon', 'meshcore', 2],
		])

		const origin = { ...BEACON, channel: 'beacon', viaUserId: c.userId }
		const { kind: _kind, ...expected } = origin
		const thread = await admin.message.list({
			operationId: op,
			kind: 'target',
			targetType: 'team',
			targetTeamId: team.id,
		})
		expect(thread).toHaveLength(1)
		expect(thread[0]?.origin).toMatchObject(expected)
		expect(thread[0]?.origin.viaName).toEqual(expect.any(String))

		const sheetOfB = await admin.assetSheet.origins({ operationId: op, assetId: b.asset.id })
		expect(sheetOfB.position).toMatchObject(expected)
		expect(sheetOfB.status).toMatchObject(expected)
		const sheetOfC = await admin.assetSheet.origins({ operationId: op, assetId: c.asset.id })
		expect(sheetOfC).toEqual({ position: null, status: null })
		expect((await admin.asset.get({ id: b.asset.id }))?.statusId).toBe(busy.id)

		const relayedCodes = ['ASSET_POSITION_SET', 'ASSET_POSITION_SET', 'ASSET_STATUS_CHANGED']
		const entries = await waitFor(async () => {
			const list = await admin.logEntry.list({ operationId: op })
			const count = list.filter((entry) => entry.origin.channel === 'beacon').length
			return count === relayedCodes.length + 1 ? list : undefined
		})
		const relayed = entries.filter((entry) => entry.origin.channel === 'beacon')
		// A's position and message, B's position and status.
		expect(relayed.map((entry) => entry.code).sort()).toEqual([
			...relayedCodes,
			'UPSTREAM_MESSAGE_SENT',
		])
		const status = relayed.find((entry) => entry.code === 'ASSET_STATUS_CHANGED')
		expect(status?.content).toContain('reçu par balise, 2 relais via')
		const others = entries.filter((entry) => entry.origin.channel !== 'beacon')
		for (const entry of others) expect(entry.origin).toEqual(INTERNET_ORIGIN)
	})

	it('keeps the current status when a deposited one is older, and says so in the Journal', async () => {
		const setup = await setUpRelay()
		const { operation, a, b, c } = setup
		const op = operation.id
		const { busy, available } = await statusesOf(setup)
		await b.caller.asset.setMyStatus({ operationId: op, statusId: busy.id })
		await waitFor(async () =>
			(await journalOf(op)).some((entry) => entry.code === 'ASSET_STATUS_CHANGED'),
		)
		const older = signedRecord(op, {
			userId: b.userId,
			assetId: b.asset.id,
			at: minutesAgo(30),
			statusId: available.id,
		})
		const unknown = signedRecord(op, {
			userId: a.userId,
			assetId: a.asset.id,
			statusId: generateId(),
		})
		const results = await c.caller.sms.depositRecords({
			operationId: op,
			records: [older, unknown],
			channel: BEACON,
		})
		expect(results.map((entry) => [entry.status, entry.reason])).toEqual([
			['older', null],
			['refused', 'unknownStatus'],
		])
		expect((await setup.admin.asset.get({ id: b.asset.id }))?.statusId).toBe(busy.id)
		const late = (await journalOf(op)).filter(
			(entry) => entry.code === 'ASSET_STATUS_RECEIVED_LATE',
		)
		expect(late).toHaveLength(1)
		expect(late[0]?.occurredAt?.getTime()).toBe(minutesAgo(30).setSeconds(0, 0))
	})

	it('refuses a status from an Observateur on the Moyen, as setMyStatus does', async () => {
		const setup = await setUpRelay()
		const { operation, a, c } = setup
		const op = operation.id
		const { busy } = await statusesOf(setup)
		await db
			.update(operationMembers)
			.set({ role: 'OBSERVER' })
			.where(and(eq(operationMembers.operationId, op), eq(operationMembers.userId, a.userId)))
		const before = (await setup.admin.asset.get({ id: a.asset.id }))?.statusId
		const record = signedRecord(op, {
			userId: a.userId,
			assetId: a.asset.id,
			statusId: busy.id,
			position: HERE,
		})
		const results = await c.caller.sms.depositRecords({
			operationId: op,
			records: [record],
			channel: BEACON,
		})
		expect(results.map((entry) => [entry.status, entry.reason])).toEqual([
			['refused', 'readOnlyRole'],
		])
		expect((await setup.admin.asset.get({ id: a.asset.id }))?.statusId).toBe(before)
		const rows = await db
			.select()
			.from(smsRelayedRecords)
			.where(eq(smsRelayedRecords.operationId, op))
		expect(rows).toHaveLength(0)
	})

	it('lets only the SOS through in Pause, as by SMS', async () => {
		const setup = await setUpRelay()
		const { operation, admin, b, c } = setup
		const op = operation.id
		const { busy } = await statusesOf(setup)
		await pauseMoyen(admin, b.caller, op)
		const status = signedRecord(op, {
			userId: b.userId,
			assetId: b.asset.id,
			at: new Date(),
			statusId: busy.id,
		})
		const sos = signedRecord(op, {
			userId: b.userId,
			assetId: b.asset.id,
			at: new Date(),
			sosAttemptId: generateId(),
		})
		const results = await c.caller.sms.depositRecords({
			operationId: op,
			records: [status, sos],
			channel: BEACON,
		})
		expect(results.map((entry) => [entry.status, entry.reason])).toEqual([
			['refused', 'paused'],
			['accepted', null],
		])
	})

	it('opens one Alerte for the same SOS by radio, SMS and internet', async () => {
		const setup = await setUpRelay()
		const { operation, admin, a, b, c } = setup
		const op = operation.id
		const attemptId = generateId()
		const sos = signedRecord(op, {
			userId: a.userId,
			assetId: a.asset.id,
			at: minutesAgo(1),
			position: HERE,
			sosAttemptId: attemptId,
		})
		const byRadio = await c.caller.sms.depositRecords({
			operationId: op,
			records: [sos],
			channel: BEACON,
		})
		const bySms = await b.caller.sms.depositRecords({ operationId: op, records: [sos] })
		const queued = await a.caller.alert.raiseSos({ operationId: op, attemptId })
		expect(byRadio[0]?.status).toBe('accepted')
		expect(bySms[0]?.status).toBe('known')
		expect(queued.id).toBe(byRadio[0]?.alertId)

		const registry = await admin.alert.listForOperation({ operationId: op })
		expect(registry).toHaveLength(1)
		expect(registry[0]?.origin).toMatchObject({ channel: 'beacon', hops: 2, viaUserId: c.userId })
		const forResponder = await admin.alert.listForResponder({ operationId: op })
		expect(forResponder.alerts[0]?.origin.channel).toBe('beacon')
	})
})
