import {
	and,
	assignments,
	db,
	eq,
	isNull,
	logEntries,
	operationMembers,
	poiAssignments,
	pool,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { journalLinesOf } from '../testing/journal-lines'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// Two gestures on the same person or the same Moyen, sent at the same time,
// leave one active Affectation or one active Dépêche, never two.
const PAIRS = 20

async function setUp() {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const admin = createCaller(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	const other = await admin.asset.create({
		name: 'Moyen 2',
		assetTypeId: asset.assetTypeId,
		organizationId: org.id,
		operationId: operation.id,
		statusId: asset.statusId,
	})
	const { ctx: memberCtx, userId } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId,
		organizationId: org.id,
		role: 'MEMBER',
	})
	const poiTypeId = await defaultPoiTypeId(adminCtx, operation.id)
	const makePoi = (name: string) =>
		admin.poi.create({ operationId: operation.id, name, poiTypeId, lat: 48.85, lon: 2.35 })
	return { admin, member: createCaller(memberCtx), operation, asset, other, userId, makePoi }
}

async function activeAssignmentsOf(operationId: string, userId: string) {
	return db
		.select()
		.from(assignments)
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.userId, userId),
				isNull(assignments.endedAt),
			),
		)
}

async function activeDispatchesOf(assetId: string) {
	return db
		.select()
		.from(poiAssignments)
		.where(and(eq(poiAssignments.assetId, assetId), isNull(poiAssignments.endedAt)))
}

// `logSystemEvent` is not awaited by the mutations: wait for the first entry, give a
// second one time to land, then count.
async function journalCount(
	operationId: string,
	code: 'POI_ASSIGNMENT_ARRIVED' | 'POI_ASSIGNMENT_CREATED',
) {
	await journalLinesOf(operationId, code)
	await new Promise((resolve) => setTimeout(resolve, 300))
	const rows = await db
		.select()
		.from(logEntries)
		.where(and(eq(logEntries.operationId, operationId), eq(logEntries.code, code)))
	return rows.length
}

describe('simultaneous Affectations', () => {
	it('two assign calls for the same person leave a single active Affectation', async () => {
		const { admin, operation, asset, other, userId } = await setUp()
		for (let pair = 0; pair < PAIRS; pair++) {
			const results = await Promise.allSettled([
				admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id }),
				admin.assignment.assign({ operationId: operation.id, userId, assetId: other.id }),
			])
			expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled'])
			expect(await activeAssignmentsOf(operation.id, userId)).toHaveLength(1)
		}
	}, 60_000)

	it('assign racing changeMine leaves a single active Affectation', async () => {
		const { admin, member, operation, asset, other, userId } = await setUp()
		for (let pair = 0; pair < PAIRS; pair++) {
			// Start each pair from neither Moyen, so `changeMine` always has somewhere to go.
			await admin.assignment.unassign({ operationId: operation.id, userId })
			const results = await Promise.allSettled([
				admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id }),
				member.assignment.changeMine({ operationId: operation.id, assetId: other.id }),
			])
			expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled'])
			expect(await activeAssignmentsOf(operation.id, userId)).toHaveLength(1)
		}
	}, 60_000)
})

describe('simultaneous Dépêches', () => {
	it('two poiAssignment.assign calls for the same Moyen leave a single active Dépêche', async () => {
		const { admin, asset, makePoi } = await setUp()
		const [a, b] = await Promise.all([makePoi('A'), makePoi('B')])
		for (let pair = 0; pair < PAIRS; pair++) {
			const results = await Promise.allSettled([
				admin.poiAssignment.assign({ poiId: a.id, assetId: asset.id }),
				admin.poiAssignment.assign({ poiId: b.id, assetId: asset.id }),
			])
			expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled'])
			expect(await activeDispatchesOf(asset.id)).toHaveLength(1)
		}
	}, 60_000)

	it('poiAssignment.assign racing the passage to the next POI leaves a single active Dépêche', async () => {
		const { admin, asset, makePoi } = await setUp()
		const [a, b] = await Promise.all([makePoi('A'), makePoi('B')])
		for (let pair = 0; pair < PAIRS; pair++) {
			// No active Dépêche and one planned POI: `advance` may go, and so may `assign`.
			for (const active of await activeDispatchesOf(asset.id)) {
				await admin.poiAssignment.unassign({ id: active.id })
			}
			await admin.tour.deleteAll({ operationId: asset.operationId })
			await admin.tour.addStop({ assetId: asset.id, poiId: b.id })

			const results = await Promise.allSettled([
				admin.poiAssignment.assign({ poiId: a.id, assetId: asset.id }),
				admin.tour.advance({ assetId: asset.id }),
			])
			expect(results[0].status).toBe('fulfilled')
			// Behind a fresh Dépêche that hasn't arrived, the passage is refused: a fact, not a race.
			if (results[1].status === 'rejected') {
				expect(results[1].reason).toMatchObject({ code: 'BAD_REQUEST' })
			}
			expect(await activeDispatchesOf(asset.id)).toHaveLength(1)
		}
	}, 60_000)

	it('a failed insert leaves the previous Dépêche active', async () => {
		const { admin, asset, makePoi } = await setUp()
		const [a, b] = await Promise.all([makePoi('A'), makePoi('B')])
		const first = await admin.poiAssignment.assign({ poiId: a.id, assetId: asset.id })

		// A real failure of the insert, after the previous Dépêche has been ended in the
		// same transaction. Scoped to this POI so no other test of this database sees it.
		await pool.query(`
			CREATE FUNCTION fail_dispatch_2494() RETURNS trigger LANGUAGE plpgsql AS $$
			BEGIN RAISE EXCEPTION 'insert refused by the test'; END $$;
			CREATE TRIGGER fail_dispatch_2494 BEFORE INSERT ON poi_assignments
			FOR EACH ROW WHEN (NEW.poi_id = '${b.id}') EXECUTE FUNCTION fail_dispatch_2494();
		`)
		try {
			await expect(admin.poiAssignment.assign({ poiId: b.id, assetId: asset.id })).rejects.toThrow()
		} finally {
			await pool.query(`
				DROP TRIGGER fail_dispatch_2494 ON poi_assignments;
				DROP FUNCTION fail_dispatch_2494();
			`)
		}

		const active = await activeDispatchesOf(asset.id)
		expect(active.map((row) => row.id)).toEqual([first.id])
	})

	it('two simultaneous markArrived write a single arrival to the Journal', async () => {
		const { admin, member, operation, asset, userId, makePoi } = await setUp()
		await admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		const poi = await makePoi('A')
		const dispatch = await admin.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })

		await Promise.all([
			member.poiAssignment.markArrived({ id: dispatch.id }),
			member.poiAssignment.markArrived({ id: dispatch.id, detected: true }),
		])

		expect(await journalCount(operation.id, 'POI_ASSIGNMENT_ARRIVED')).toBe(1)
	})

	it('a resend with the same id, even simultaneous, returns the same Dépêche', async () => {
		const { admin, operation, asset, makePoi } = await setUp()
		const [a, b] = await Promise.all([makePoi('A'), makePoi('B')])
		const id = crypto.randomUUID()

		const [first, second] = await Promise.all([
			admin.poiAssignment.assign({ id, poiId: a.id, assetId: asset.id }),
			admin.poiAssignment.assign({ id, poiId: a.id, assetId: asset.id }),
		])
		expect([first.id, second.id]).toEqual([id, id])
		expect(await journalCount(operation.id, 'POI_ASSIGNMENT_CREATED')).toBe(1)

		// Still the same one once the Moyen has moved on.
		await admin.poiAssignment.assign({ poiId: b.id, assetId: asset.id })
		const late = await admin.poiAssignment.assign({ id, poiId: a.id, assetId: asset.id })
		expect(late.id).toBe(id)
		expect((await activeDispatchesOf(asset.id)).map((row) => row.poiId)).toEqual([b.id])
	})
})
