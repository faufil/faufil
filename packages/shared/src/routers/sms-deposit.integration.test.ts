import {
	alerts,
	and,
	assetPositionHistory,
	assetPositions,
	assignments,
	db,
	eq,
	logEntries,
	messages,
	pool,
	smsRelayedRecords,
} from '@faufil/db'
import {
	type SmsRecordInput,
	base64UrlDecode,
	base64UrlEncode,
	encodeSmsRecord,
} from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { smsRecordKey } from '../sms-record-key'
import { createCaller, signUpAndAuthenticate, waitFor } from '../testing/router-harness'
import {
	addOperationMember,
	minutesAgo,
	pauseMoyen,
	setUpSmsOperation,
} from '../testing/sms-fixture'

afterAll(async () => {
	await pool.end()
})

// Three crew members, each on a Moyen of their own; A's Moyen is in an Équipe. Records are
// signed as the App Terrain does, with the key its owner gets in her mission context.
type Caller = ReturnType<typeof createCaller>
type SmsOperation = Awaited<ReturnType<typeof setUpSmsOperation>>
interface Crew {
	userId: string
	asset: SmsOperation['asset']
	caller: Caller
}

async function setUpRelay(): Promise<
	SmsOperation & { team: { id: string }; a: Crew; b: Crew; c: Crew }
> {
	const base = await setUpSmsOperation()
	const { admin, operation, org } = base
	const team = await admin.team.create({
		name: 'Nord',
		operationId: operation.id,
		organizationId: org.id,
	})
	await admin.asset.update({ id: base.asset.id, teamId: team.id })
	const statusId = base.asset.statusId

	const addCrew = async (assetName: string): Promise<Crew> => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const asset = await admin.asset.create({
			name: assetName,
			assetTypeId: base.asset.assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			statusId,
		})
		await addOperationMember(operation.id, userId, org.id, 'MEMBER')
		await admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		return { userId, asset, caller: createCaller(ctx) }
	}
	const b = await addCrew('VPS 2')
	const c = await addCrew('VPS 3')
	// The records are dated a few minutes back: everyone was already on their Moyen then.
	await db
		.update(assignments)
		.set({ startedAt: new Date(Date.now() - 3_600_000) })
		.where(eq(assignments.operationId, operation.id))
	return {
		...base,
		team,
		a: { userId: base.userId, asset: base.asset, caller: base.crew },
		b,
		c,
	}
}

type RecordFields = Partial<SmsRecordInput> & Pick<SmsRecordInput, 'userId' | 'assetId'>

/** A record signed by `signerId` (its author by default), base64url as the phone deposits it. */
function signedRecord(operationId: string, fields: RecordFields, signerId = fields.userId) {
	const bytes = encodeSmsRecord(
		{ at: minutesAgo(2), ...fields },
		operationId,
		smsRecordKey(operationId, signerId),
	)
	return base64UrlEncode(bytes)
}

/** The same record with one byte changed at `offset`, as a relay that edits it would. */
function tampered(encoded: string, offset: number) {
	const bytes = base64UrlDecode(encoded) ?? new Uint8Array()
	bytes[offset] = (bytes[offset] ?? 0) ^ 0x01
	return base64UrlEncode(bytes)
}

const HERE = { lat: 44.68241, lon: 6.12345, accuracyMeters: 12 }
const THERE = { lat: 44.7, lon: 6.2, accuracyMeters: 30 }

const journalOf = (operationId: string, code: 'SMS_RECORDS_REFUSED' | 'ASSET_POSITION_SET') =>
	db
		.select()
		.from(logEntries)
		.where(and(eq(logEntries.operationId, operationId), eq(logEntries.code, code)))

const sosOf = (assetId: string) =>
	db
		.select()
		.from(alerts)
		.where(and(eq(alerts.assetId, assetId), eq(alerts.cause, 'sos')))

const positionOf = async (assetId: string) =>
	(await db.select().from(assetPositions).where(eq(assetPositions.assetId, assetId)))[0]

// A and B have no internet, C has. A writes to B, B writes to C adding
// A's records, and C's phone deposits everything.
describe('sms.depositRecords, from A through B to C', () => {
	it('records the position and the message of A and B, « via » C', async () => {
		const { operation, team, a, b, c } = await setUpRelay()
		const op = operation.id
		const fromA = signedRecord(op, {
			userId: a.userId,
			assetId: a.asset.id,
			at: minutesAgo(4),
			position: HERE,
			message: 'Arrivés au refuge',
		})
		const fromB = signedRecord(op, { userId: b.userId, assetId: b.asset.id, position: THERE })

		const results = await c.caller.sms.depositRecords({ operationId: op, records: [fromA, fromB] })
		expect(results.map((entry) => entry.status)).toEqual(['accepted', 'accepted'])

		expect(await positionOf(a.asset.id)).toMatchObject({
			lat: HERE.lat,
			lastCapturedAt: minutesAgo(4),
		})
		expect(await positionOf(b.asset.id)).toMatchObject({ lat: THERE.lat, lon: THERE.lon })

		// A's Moyen is in the Équipe « Nord »: the message enters that fil, at its writing time.
		const [message] = await db.select().from(messages).where(eq(messages.operationId, op))
		expect(message).toMatchObject({
			id: results[0]?.messageId,
			targetType: 'team',
			targetTeamId: team.id,
			authorId: a.userId,
			text: 'Arrivés au refuge',
			writtenAt: minutesAgo(4),
		})

		const relayed = await db
			.select()
			.from(smsRelayedRecords)
			.where(eq(smsRelayedRecords.operationId, op))
		expect(relayed).toHaveLength(2)
		expect(relayed.every((row) => row.viaUserId === c.userId)).toBe(true)
		expect(relayed.find((row) => row.assetId === a.asset.id)).toMatchObject({
			positionOutcome: 'current',
			messageId: message?.id,
		})

		const placed = await waitFor(async () => {
			const rows = await journalOf(op, 'ASSET_POSITION_SET')
			return rows.length === 2 ? rows : undefined
		})
		expect(placed.every((row) => row.content.includes('reçue par SMS'))).toBe(true)
		expect(placed.every((row) => row.content.includes('Via '))).toBe(true)
	})

	it('answers « known » for a record deposited twice, and gives one message', async () => {
		const { operation, a, b, c } = await setUpRelay()
		const op = operation.id
		const record = signedRecord(op, {
			userId: a.userId,
			assetId: a.asset.id,
			message: 'Tout va bien',
		})

		const [first] = await b.caller.sms.depositRecords({ operationId: op, records: [record] })
		const [again] = await c.caller.sms.depositRecords({ operationId: op, records: [record] })
		expect(first?.status).toBe('accepted')
		expect(again).toMatchObject({ status: 'known', messageId: first?.messageId })
		expect(await db.select().from(messages).where(eq(messages.operationId, op))).toHaveLength(1)
	})

	it('refuses a record that B changed, keeps the others, and notes it once without its content', async () => {
		const { operation, a, b, c } = await setUpRelay()
		const op = operation.id
		const fromA = signedRecord(op, { userId: a.userId, assetId: a.asset.id, position: HERE })
		// Byte 13 is inside the latitude: B moves A on the map.
		const moved = tampered(fromA, 13)
		const otherMoved = tampered(fromA, 14)
		const fromB = signedRecord(op, { userId: b.userId, assetId: b.asset.id, position: THERE })

		const results = await c.caller.sms.depositRecords({
			operationId: op,
			records: [moved, fromB, otherMoved],
		})
		expect(results.map(({ status, reason }) => [status, reason])).toEqual([
			['refused', 'badSignature'],
			['accepted', null],
			['refused', 'badSignature'],
		])
		expect(await positionOf(a.asset.id)).toBeUndefined()

		const [entry] = await waitFor(async () => {
			const rows = await journalOf(op, 'SMS_RECORDS_REFUSED')
			return rows.length > 0 ? rows : undefined
		})
		expect(await journalOf(op, 'SMS_RECORDS_REFUSED')).toHaveLength(1)
		expect(entry?.content).toContain('2 fiches')
		expect(entry?.content).not.toContain(String(HERE.lat))
	})

	it('refuses a SOS of A that B made up with his own key', async () => {
		const { operation, a, b, c } = await setUpRelay()
		const op = operation.id
		const forged = signedRecord(
			op,
			{ userId: a.userId, assetId: a.asset.id, sosAttemptId: crypto.randomUUID(), position: HERE },
			b.userId,
		)
		const [result] = await c.caller.sms.depositRecords({ operationId: op, records: [forged] })
		expect(result).toMatchObject({ status: 'refused', reason: 'badSignature', alertId: null })
		expect(await sosOf(a.asset.id)).toHaveLength(0)
	})
})

describe('sms.depositRecords, SOS', () => {
	it('opens the Alerte of a relayed SOS without anyone confirming it, and ends the Pause', async () => {
		const { admin, operation, a, c } = await setUpRelay()
		const op = operation.id
		const statuses = await pauseMoyen(admin, a.caller, op)
		const sos = signedRecord(op, {
			userId: a.userId,
			assetId: a.asset.id,
			at: minutesAgo(3),
			position: HERE,
			sosAttemptId: crypto.randomUUID(),
			message: 'cheville cassee',
		})

		const [result] = await c.caller.sms.depositRecords({ operationId: op, records: [sos] })
		expect(result?.status).toBe('accepted')
		const [alert] = await sosOf(a.asset.id)
		expect(alert).toMatchObject({
			id: result?.alertId,
			state: 'open',
			userId: a.userId,
			lastLat: HERE.lat,
			lastCapturedAt: minutesAgo(3),
		})
		const moyen = (await admin.asset.list({ operationId: op })).find((row) => row.id === a.asset.id)
		expect(statuses.find((status) => status.id === moyen?.statusId)?.code).toBe('available')
	})

	it('finds the Alerte the queue already opened, and the queue finds the one the SMS opened, even lifted', async () => {
		const { operation, a, b, c } = await setUpRelay()
		const op = operation.id

		const queuedFirst = crypto.randomUUID()
		const opened = await a.caller.alert.raiseSos({ operationId: op, attemptId: queuedFirst })
		const sos = (attemptId: string, userId: string, assetId: string) =>
			signedRecord(op, { userId, assetId, sosAttemptId: attemptId, position: HERE })
		const [late] = await c.caller.sms.depositRecords({
			operationId: op,
			records: [sos(queuedFirst, a.userId, a.asset.id)],
		})
		// Same Alerte; the record still counts as accepted, since its position moved the Moyen.
		expect(late).toMatchObject({ status: 'accepted', alertId: opened.id })
		expect(await sosOf(a.asset.id)).toHaveLength(1)

		const smsFirst = crypto.randomUUID()
		const [first] = await c.caller.sms.depositRecords({
			operationId: op,
			records: [sos(smsFirst, b.userId, b.asset.id)],
		})
		const alertId = first?.alertId ?? ''
		await b.caller.alert.lift({ id: alertId })
		const queued = await b.caller.alert.raiseSos({ operationId: op, attemptId: smsFirst })
		expect(queued.id).toBe(alertId)
		expect(await sosOf(b.asset.id)).toHaveLength(1)
	})
})

describe('sms.depositRecords, rules', () => {
	it('takes the positions sent after a relayed SOS, which ended the Pause at its own time', async () => {
		const { admin, operation, a, c } = await setUpRelay()
		const op = operation.id
		await pauseMoyen(admin, a.caller, op)
		// The Pause began ten minutes ago; A sent a SOS 3 minutes ago, then a position.
		await db
			.update(logEntries)
			.set({ createdAt: minutesAgo(10) })
			.where(and(eq(logEntries.targetId, a.asset.id), eq(logEntries.code, 'ASSET_STATUS_CHANGED')))
		const records = [
			signedRecord(op, {
				userId: a.userId,
				assetId: a.asset.id,
				at: minutesAgo(3),
				position: HERE,
				sosAttemptId: crypto.randomUUID(),
			}),
			signedRecord(op, {
				userId: a.userId,
				assetId: a.asset.id,
				at: minutesAgo(1),
				position: THERE,
			}),
			signedRecord(op, {
				userId: a.userId,
				assetId: a.asset.id,
				at: minutesAgo(5),
				position: THERE,
			}),
		]
		const results = await c.caller.sms.depositRecords({ operationId: op, records })
		expect(results.map(({ status, reason }) => [status, reason])).toEqual([
			['accepted', null],
			['accepted', null],
			['refused', 'paused'],
		])
		expect(await positionOf(a.asset.id)).toMatchObject({
			lat: THERE.lat,
			lastCapturedAt: minutesAgo(1),
		})
	})

	it('writes a record deposited by two phones at once only once', async () => {
		const { operation, a, b, c } = await setUpRelay()
		const op = operation.id
		const record = signedRecord(op, { userId: a.userId, assetId: a.asset.id, position: HERE })
		const both = await Promise.all(
			[b, c].map((crew) => crew.caller.sms.depositRecords({ operationId: op, records: [record] })),
		)
		expect(both.map(([entry]) => entry?.status).sort()).toEqual(['accepted', 'known'])
		const trail = await db
			.select()
			.from(assetPositionHistory)
			.where(eq(assetPositionHistory.assetId, a.asset.id))
		expect(trail).toHaveLength(1)
	})

	it('puts an older position in the history only', async () => {
		const { operation, a, c } = await setUpRelay()
		const op = operation.id
		const newer = signedRecord(op, {
			userId: a.userId,
			assetId: a.asset.id,
			at: minutesAgo(1),
			position: THERE,
		})
		const older = signedRecord(op, {
			userId: a.userId,
			assetId: a.asset.id,
			at: minutesAgo(5),
			position: HERE,
		})

		const results = await c.caller.sms.depositRecords({ operationId: op, records: [newer, older] })
		expect(results.map((entry) => entry.status)).toEqual(['accepted', 'older'])
		expect(await positionOf(a.asset.id)).toMatchObject({ lat: THERE.lat })
		const trail = await db
			.select()
			.from(assetPositionHistory)
			.where(eq(assetPositionHistory.assetId, a.asset.id))
		expect(trail.map((row) => row.lat).sort()).toEqual([HERE.lat, THERE.lat].sort())
	})

	it('refuses a time in the future, a Moyen the author was not on, and a damaged record', async () => {
		const { operation, a, b, c } = await setUpRelay()
		const op = operation.id
		const future = new Date(Date.now() + 10 * 60_000)
		const results = await c.caller.sms.depositRecords({
			operationId: op,
			records: [
				signedRecord(op, { userId: a.userId, assetId: a.asset.id, at: future, position: HERE }),
				signedRecord(op, { userId: a.userId, assetId: b.asset.id, position: HERE }),
				'AAAA',
			],
		})
		expect(results.map((entry) => entry.reason)).toEqual(['future', 'notAssigned', 'corrupt'])
	})

	it('refuses a position read during a Pause', async () => {
		const { admin, operation, a, c } = await setUpRelay()
		const op = operation.id
		await pauseMoyen(admin, a.caller, op)
		const record = signedRecord(op, {
			userId: a.userId,
			assetId: a.asset.id,
			at: new Date(),
			position: HERE,
		})
		const [result] = await c.caller.sms.depositRecords({ operationId: op, records: [record] })
		expect(result).toMatchObject({ status: 'refused', reason: 'paused' })
		expect(await positionOf(a.asset.id)).toBeUndefined()
	})

	it('refuses everything on a closed Operation', async () => {
		const { admin, operation, a, c } = await setUpRelay()
		const op = operation.id
		const records = [
			signedRecord(op, { userId: a.userId, assetId: a.asset.id, position: HERE }),
			signedRecord(op, { userId: a.userId, assetId: a.asset.id, message: 'Retour' }),
		]
		await admin.operation.update({ id: op, status: 'CLOSED' })
		const results = await c.caller.sms.depositRecords({ operationId: op, records })
		expect(results.map((entry) => entry.reason)).toEqual(['operationClosed', 'operationClosed'])
	})

	it('takes deposits only from a person assigned in the Operation', async () => {
		const { operation, org, a } = await setUpRelay()
		const { userId, ctx } = await signUpAndAuthenticate()
		await addOperationMember(operation.id, userId, org.id, 'MEMBER')
		const record = signedRecord(operation.id, {
			userId: a.userId,
			assetId: a.asset.id,
			position: HERE,
		})
		await expect(
			createCaller(ctx).sms.depositRecords({ operationId: operation.id, records: [record] }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('field.missionContext smsRecordKey', () => {
	it('gives each person her own key, only while the SMS are on', async () => {
		const { admin, operation, a, b } = await setUpRelay()
		const op = operation.id
		const keyOf = async (caller: typeof a.caller) =>
			(await caller.field.missionContext({ operationId: op })).smsRecordKey

		expect(await keyOf(a.caller)).toBeNull()
		await admin.sms.updateTeamSettings({ operationId: op, teammatesEnabled: true })
		const keyA = await keyOf(a.caller)
		const keyB = await keyOf(b.caller)
		expect(keyA).not.toBeNull()
		expect(keyA).not.toBe(keyB)
		expect(base64UrlDecode(keyA ?? '')).toEqual(smsRecordKey(op, a.userId))
	})
})
