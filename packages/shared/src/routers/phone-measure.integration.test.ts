// Mesures du téléphone : config, ingest, purge à 30 jours, et ce qu'elles
// ajoutent au rejeu. Les données de test sont inventées.
import { assets, db, eq, instanceManagers, phoneMeasures, pool, positions } from '@faufil/db'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { purgeExpiredPhoneMeasures } from '../phone-measure'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

beforeEach(() => {
	vi.stubEnv('PHONE_MEASURES_USERS', '*')
})
afterEach(() => {
	vi.unstubAllEnvs()
})

const MIN = 60_000

/** Un instant tel qu'il traverse le transport JSON : du texte ISO, pas un `Date`. */
const wire = (date: Date) => date.toISOString() as unknown as Date

async function assignedPerson() {
	const { userId, ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
	return { userId, ctx, caller, operationId: operation.id, assetId: asset.id }
}

/** Une ligne telle que l'app l'envoie : JSON, l'heure en texte ISO. */
function row(operationId: string, seq: number, capturedAt: Date, extra: object = {}) {
	return { operationId, capturedAt: capturedAt.toISOString(), launchId: 'L1', seq, ...extra }
}

const measuresOf = (userId: string) =>
	db.select().from(phoneMeasures).where(eq(phoneMeasures.userId, userId))

describe('phoneMeasure.config', () => {
	it('tells the app whether to measure, from PHONE_MEASURES_USERS', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)
		expect(await caller.phoneMeasure.config()).toEqual({ measure: true })
		vi.stubEnv('PHONE_MEASURES_USERS', '')
		expect(await caller.phoneMeasure.config()).toEqual({ measure: false })
		vi.stubEnv('PHONE_MEASURES_USERS', `other,${userId}`)
		expect(await caller.phoneMeasure.config()).toEqual({ measure: true })
	})
})

describe('phoneMeasure.ingest', () => {
	it('stores phone rows with the clock offset and answers the last sequence kept', async () => {
		const person = await assignedPerson()
		const now = Date.now()
		// Le téléphone est en avance de 5 minutes.
		const sentAt = wire(new Date(now + 5 * MIN))
		const result = await person.caller.phoneMeasure.ingest({
			sentAt,
			rows: [
				row(person.operationId, 1, new Date(now - 2 * MIN), { network: '4g', signal: 3 }),
				row(person.operationId, 2, new Date(now - MIN), { network: 'none' }),
				{ operationId: person.operationId, seq: 3 },
				row(person.operationId, 4, new Date(now), { network: '6g' }),
			],
		})
		expect(result).toEqual({ lastSeq: 2, kept: 2, discarded: 2 })

		const rows = await measuresOf(person.userId)
		expect(rows.map((r) => [r.source, r.seq, r.network])).toEqual(
			expect.arrayContaining([
				['phone', 1, '4g'],
				['phone', 2, 'none'],
			]),
		)
		const offset = rows[0]?.clockOffsetMs ?? 0
		expect(Math.abs(offset + 5 * MIN)).toBeLessThan(5_000)
	})

	it('does not duplicate a batch sent twice', async () => {
		const person = await assignedPerson()
		const input = {
			sentAt: wire(new Date()),
			rows: [row(person.operationId, 1, new Date()), row(person.operationId, 2, new Date())],
		}
		await person.caller.phoneMeasure.ingest(input)
		expect(await person.caller.phoneMeasure.ingest(input)).toMatchObject({ lastSeq: 2, kept: 2 })
		expect(await measuresOf(person.userId)).toHaveLength(2)
	})

	it('records nothing when the variable is empty', async () => {
		vi.stubEnv('PHONE_MEASURES_USERS', '')
		const person = await assignedPerson()
		const result = await person.caller.phoneMeasure.ingest({
			sentAt: wire(new Date()),
			rows: [row(person.operationId, 1, new Date())],
		})
		expect(result).toEqual({ lastSeq: null, kept: 0, discarded: 1 })
		expect(await measuresOf(person.userId)).toHaveLength(0)
	})

	it('records nothing outside tracking: no Assignment, or a Pause', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		await createCaller(ctx).phoneMeasure.ingest({
			sentAt: wire(new Date()),
			rows: [row(operation.id, 1, new Date())],
		})
		expect(await measuresOf(userId)).toHaveLength(0)

		const paused = await assignedPerson()
		const statuses = await paused.caller.assetStatus.list({ operationId: paused.operationId })
		const unavailable = statuses.find((s) => s.code === 'unavailable')
		if (!unavailable) throw new Error('unavailable status not seeded')
		await db.update(assets).set({ statusId: unavailable.id }).where(eq(assets.id, paused.assetId))
		await paused.caller.phoneMeasure.ingest({
			sentAt: wire(new Date()),
			rows: [row(paused.operationId, 1, new Date())],
		})
		expect(await measuresOf(paused.userId)).toHaveLength(0)
	})
})

describe('purgeExpiredPhoneMeasures', () => {
	it('deletes the rows received more than 30 days ago, and keeps the rest', async () => {
		const person = await assignedPerson()
		const now = new Date('2027-03-01T12:00:00Z')
		const base = {
			userId: person.userId,
			operationId: person.operationId,
			source: 'phone' as const,
			launchId: 'L1',
			capturedAt: now,
		}
		await db.insert(phoneMeasures).values([
			{
				...base,
				id: crypto.randomUUID(),
				seq: 1,
				receivedAt: new Date(now.getTime() - 31 * 86_400_000),
			},
			{
				...base,
				id: crypto.randomUUID(),
				seq: 2,
				receivedAt: new Date(now.getTime() - 30 * 86_400_000),
			},
			{
				...base,
				id: crypto.randomUUID(),
				seq: 3,
				receivedAt: new Date(now.getTime() - 86_400_000),
			},
		])
		expect(await purgeExpiredPhoneMeasures(now)).toBeGreaterThanOrEqual(1)
		const left = await measuresOf(person.userId)
		expect(left.map((r) => r.seq).sort()).toEqual([2, 3])
	})
})

describe('phoneReplay.getReplay with Phone Measures', () => {
	it('corrects the delay with the phone clock and gives each gap a cause', async () => {
		const person = await assignedPerson()
		await db.insert(instanceManagers).values({ userId: person.userId })
		const start = Date.now() - 60 * MIN
		const ahead = 5 * MIN
		// Positions captured on a clock 5 minutes ahead, received 3 s after the real capture.
		// A 10-minute gap between minute 5 and minute 15.
		const captures = [0, 1, 2, 3, 4, 5, 15, 16].map((m) => start + m * MIN)
		await db.insert(positions).values(
			captures.map((at) => ({
				id: crypto.randomUUID(),
				operationId: person.operationId,
				userId: person.userId,
				assetId: person.assetId,
				lat: 45.9,
				lon: 6.1,
				accuracy: 8,
				capturedAt: new Date(at + ahead),
				receivedAt: new Date(at + 3_000),
			})),
		)
		const measure = (m: number, launchId: string, offset: number) => ({
			id: crypto.randomUUID(),
			userId: person.userId,
			operationId: person.operationId,
			source: 'phone' as const,
			capturedAt: new Date(start + m * MIN + ahead),
			launchId,
			seq: m,
			network: '4g',
			clockOffsetMs: offset,
		})
		await db
			.insert(phoneMeasures)
			.values([
				measure(0, 'L1', -ahead + 400),
				measure(5, 'L1', -ahead + 900),
				measure(15, 'L2', -ahead + 300),
			])

		const replay = await person.caller.phoneReplay.getReplay({
			operationId: person.operationId,
			assetId: person.assetId,
			userId: person.userId,
			from: wire(new Date(start)),
			to: wire(new Date(start + 30 * MIN)),
		})
		for (const point of replay.points) {
			expect(Math.abs(point.lagSeconds - 3)).toBeLessThanOrEqual(1)
		}
		expect(replay.clockOffsets.map((o) => [o.launchId, o.offsetMs])).toEqual([
			['L1', -ahead + 400],
			['L2', -ahead + 300],
		])
		expect(replay.measures).toHaveLength(3)
		expect(replay.episodes.find((e) => e.kind === 'gap')).toMatchObject({ cause: 'appStopped' })
	})
})
