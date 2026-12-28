import {
	and,
	assignments,
	db,
	eq,
	logEntries,
	operationMembers,
	operations,
	poiAssignments,
	pool,
	tourStops,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { resolveRecipients } from '../push/resolve-recipients'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// Tournées: planned POIs behind a Moyen's active Dépêche.
async function setUp(role: 'MEMBER' | 'OBSERVER' = 'MEMBER') {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const admin = createCaller(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	const poiTypeId = await defaultPoiTypeId(adminCtx, operation.id)
	const makePoi = (name: string) =>
		admin.poi.create({ operationId: operation.id, name, poiTypeId, lat: 48.85, lon: 2.35 })
	const [a, b, c] = await Promise.all([makePoi('A'), makePoi('B'), makePoi('C')])

	const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId: memberUserId,
		organizationId: org.id,
		role,
	})
	await admin.assignment.assign({
		operationId: operation.id,
		userId: memberUserId,
		assetId: asset.id,
	})
	const member = createCaller(memberCtx)
	// A second Moyen the member is not crew of.
	const other = await admin.asset.create({
		name: 'Autre moyen',
		assetTypeId: asset.assetTypeId,
		organizationId: org.id,
		operationId: operation.id,
		statusId: asset.statusId,
	})
	return {
		admin,
		member,
		operation,
		asset,
		other,
		pois: [a, b, c] as [typeof a, typeof a, typeof a],
	}
}

describe('tour router', () => {
	it('operations.field_tour_reorder_enabled defaults to false and is written by operation.update', async () => {
		const { admin, operation } = await setUp()
		const [row] = await db.select().from(operations).where(eq(operations.id, operation.id))
		expect(row?.fieldTourReorderEnabled).toBe(false)
		const updated = await admin.operation.update({
			id: operation.id,
			fieldTourReorderEnabled: true,
		})
		expect(updated.fieldTourReorderEnabled).toBe(true)
	})

	it('addStop appends pinned stops in order and list returns them with the active head', async () => {
		const { admin, operation, asset, pois } = await setUp()
		const head = await admin.poiAssignment.assign({ poiId: pois[0].id, assetId: asset.id })
		const s1 = await admin.tour.addStop({ assetId: asset.id, poiId: pois[1].id })
		const s2 = await admin.tour.addStop({ assetId: asset.id, poiId: pois[2].id })
		expect([s1.rank, s2.rank]).toEqual([1, 2])
		expect(s1.pinned).toBe(true)

		const tours = await admin.tour.list({ operationId: operation.id })
		const tour = tours.find((t) => t.assetId === asset.id)
		expect(tour?.head?.id).toBe(head.id)
		expect(tour?.stops.map((s) => s.poiId)).toEqual([pois[1].id, pois[2].id])
	})

	it('refuses a POI already planned, already the active dispatch, or from another Operation', async () => {
		const { admin, asset, other, pois } = await setUp()
		await admin.poiAssignment.assign({ poiId: pois[0].id, assetId: asset.id })
		await admin.tour.addStop({ assetId: asset.id, poiId: pois[1].id })
		await expect(
			admin.tour.addStop({ assetId: other.id, poiId: pois[1].id }),
		).rejects.toMatchObject({
			code: 'CONFLICT',
		})
		await expect(
			admin.tour.addStop({ assetId: asset.id, poiId: pois[0].id }),
		).rejects.toMatchObject({
			code: 'CONFLICT',
		})
		const foreign = await setUp()
		await expect(
			admin.tour.addStop({ assetId: asset.id, poiId: foreign.pois[0].id }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	describe('rights', () => {
		it('lets a crew member add to their own Moyen only while fieldPoiSelfAssignmentEnabled is on, never to another', async () => {
			const { admin, member, operation, asset, other, pois } = await setUp()
			await expect(
				member.tour.addStop({ assetId: asset.id, poiId: pois[0].id }),
			).resolves.toBeTruthy()
			await expect(
				member.tour.addStop({ assetId: other.id, poiId: pois[1].id }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
			await admin.operation.update({ id: operation.id, fieldPoiSelfAssignmentEnabled: false })
			await expect(
				member.tour.addStop({ assetId: asset.id, poiId: pois[1].id }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
			// Admin/Éditeur are not gated by the toggle.
			await expect(
				admin.tour.addStop({ assetId: other.id, poiId: pois[1].id }),
			).resolves.toBeTruthy()
		})

		it('lets a crew member remove from their own Moyen without validation, not from another', async () => {
			const { admin, member, asset, other, pois } = await setUp()
			const mine = await admin.tour.addStop({ assetId: asset.id, poiId: pois[0].id })
			const theirs = await admin.tour.addStop({ assetId: other.id, poiId: pois[1].id })
			await expect(member.tour.removeStop({ id: theirs.id })).rejects.toMatchObject({
				code: 'FORBIDDEN',
			})
			await member.tour.removeStop({ id: mine.id })
			expect(await db.select().from(tourStops).where(eq(tourStops.id, mine.id))).toHaveLength(0)
		})

		it('keeps reorder, pin, unpin, delete and deleteAll for Admin/Éditeur, except reorder when the Operation opts in', async () => {
			const { admin, member, operation, asset, pois } = await setUp()
			const s1 = await admin.tour.addStop({ assetId: asset.id, poiId: pois[0].id })
			const s2 = await admin.tour.addStop({ assetId: asset.id, poiId: pois[1].id })
			const swapped = { assetId: asset.id, stopIds: [s2.id, s1.id] }
			await expect(member.tour.reorder(swapped)).rejects.toMatchObject({ code: 'FORBIDDEN' })
			await expect(member.tour.pin({ id: s1.id })).rejects.toMatchObject({ code: 'FORBIDDEN' })
			await expect(member.tour.unpin({ id: s1.id })).rejects.toMatchObject({ code: 'FORBIDDEN' })
			await expect(member.tour.delete({ assetId: asset.id })).rejects.toMatchObject({
				code: 'FORBIDDEN',
			})
			await expect(member.tour.deleteAll({ operationId: operation.id })).rejects.toMatchObject({
				code: 'FORBIDDEN',
			})
			await admin.operation.update({ id: operation.id, fieldTourReorderEnabled: true })
			const reordered = await member.tour.reorder(swapped)
			expect(reordered.map((s) => s.id)).toEqual([s2.id, s1.id])
		})

		it('refuses an Observer', async () => {
			const { member, asset, pois } = await setUp('OBSERVER')
			await expect(
				member.tour.addStop({ assetId: asset.id, poiId: pois[0].id }),
			).rejects.toMatchObject({
				code: 'FORBIDDEN',
			})
		})
	})

	it('reorder renumbers 1..n, never touches the active head, and rejects anything but a permutation', async () => {
		const { admin, asset, pois } = await setUp()
		const head = await admin.poiAssignment.assign({ poiId: pois[0].id, assetId: asset.id })
		const s1 = await admin.tour.addStop({ assetId: asset.id, poiId: pois[1].id })
		const s2 = await admin.tour.addStop({ assetId: asset.id, poiId: pois[2].id })

		const result = await admin.tour.reorder({ assetId: asset.id, stopIds: [s2.id, s1.id] })
		expect(result.map((s) => [s.id, s.rank])).toEqual([
			[s2.id, 1],
			[s1.id, 2],
		])
		await expect(admin.tour.reorder({ assetId: asset.id, stopIds: [s1.id] })).rejects.toMatchObject(
			{
				code: 'BAD_REQUEST',
			},
		)
		await expect(
			admin.tour.reorder({ assetId: asset.id, stopIds: [s1.id, s1.id] }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })

		const [active] = await db
			.select()
			.from(poiAssignments)
			.where(and(eq(poiAssignments.assetId, asset.id), eq(poiAssignments.id, head.id)))
		expect(active?.endedAt).toBeNull()
	})

	it('pin / unpin toggle the flag', async () => {
		const { admin, asset, pois } = await setUp()
		const stop = await admin.tour.addStop({ assetId: asset.id, poiId: pois[0].id })
		expect((await admin.tour.unpin({ id: stop.id })).pinned).toBe(false)
		expect((await admin.tour.pin({ id: stop.id })).pinned).toBe(true)
	})

	it('delete frees the planned POIs without touching the active Dépêche; deleteAll does it for the Operation', async () => {
		const { admin, operation, asset, other, pois } = await setUp()
		const head = await admin.poiAssignment.assign({ poiId: pois[0].id, assetId: asset.id })
		await admin.tour.addStop({ assetId: asset.id, poiId: pois[1].id })
		await admin.tour.addStop({ assetId: other.id, poiId: pois[2].id })

		expect(await admin.tour.delete({ assetId: asset.id })).toEqual({ deleted: 1 })
		const [active] = await db.select().from(poiAssignments).where(eq(poiAssignments.id, head.id))
		expect(active?.endedAt).toBeNull()
		// Freed: the POI can be planned again.
		await expect(admin.tour.addStop({ assetId: other.id, poiId: pois[1].id })).resolves.toBeTruthy()

		expect(await admin.tour.deleteAll({ operationId: operation.id })).toEqual({ deleted: 2 })
		expect(
			await db.select().from(tourStops).where(eq(tourStops.operationId, operation.id)),
		).toHaveLength(0)
		const [stillActive] = await db
			.select()
			.from(poiAssignments)
			.where(eq(poiAssignments.id, head.id))
		expect(stillActive?.endedAt).toBeNull()
	})

	describe('advance', () => {
		it('is refused until the active Dépêche has arrived, then promotes the first stop', async () => {
			const { admin, member, asset, pois } = await setUp()
			const head = await admin.poiAssignment.assign({ poiId: pois[0].id, assetId: asset.id })
			const s1 = await admin.tour.addStop({ assetId: asset.id, poiId: pois[1].id })
			const s2 = await admin.tour.addStop({ assetId: asset.id, poiId: pois[2].id })

			await expect(member.tour.advance({ assetId: asset.id })).rejects.toMatchObject({
				code: 'BAD_REQUEST',
			})

			await member.poiAssignment.markArrived({ id: head.id })
			const next = await member.tour.advance({ assetId: asset.id })
			expect(next.poiId).toBe(pois[1].id)
			expect(next.endedAt).toBeNull()
			// Crew's own dispatch is pre-acknowledged, like `assign`'s field door.
			expect(next.acknowledgedAt).not.toBeNull()

			expect(await db.select().from(tourStops).where(eq(tourStops.id, s1.id))).toHaveLength(0)
			const [rest] = await db.select().from(tourStops).where(eq(tourStops.id, s2.id))
			expect(rest?.rank).toBe(1)
		})

		it('works after the Dépêche is cancelled, lets Admin advance a Moyen, and refuses an empty Tournée', async () => {
			const { admin, member, asset, pois } = await setUp()
			const head = await admin.poiAssignment.assign({ poiId: pois[0].id, assetId: asset.id })
			await admin.tour.addStop({ assetId: asset.id, poiId: pois[1].id })
			await admin.poiAssignment.unassign({ id: head.id })

			const next = await admin.tour.advance({ assetId: asset.id })
			expect(next.poiId).toBe(pois[1].id)
			expect(next.acknowledgedAt).toBeNull()
			await member.poiAssignment.markArrived({ id: next.id })
			await expect(admin.tour.advance({ assetId: asset.id })).rejects.toMatchObject({
				code: 'BAD_REQUEST',
			})
		})

		it('refuses a member who is not the Moyen crew', async () => {
			const { admin, member, other, pois } = await setUp()
			await admin.tour.addStop({ assetId: other.id, poiId: pois[0].id })
			await expect(member.tour.advance({ assetId: other.id })).rejects.toMatchObject({
				code: 'FORBIDDEN',
			})
		})
	})

	it('writes a TOUR_UPDATED Journal entry per gesture targeting the Moyen', async () => {
		const { admin, operation, asset, pois } = await setUp()
		await admin.tour.addStop({ assetId: asset.id, poiId: pois[0].id })
		const entry = await waitFor(async () => {
			const [row] = await db
				.select()
				.from(logEntries)
				.where(and(eq(logEntries.operationId, operation.id), eq(logEntries.code, 'TOUR_UPDATED')))
			return row
		})
		expect(entry.targetType).toBe('asset')
		expect(entry.targetId).toBe(asset.id)
		expect(entry.kind).toBe('system')
	})

	it('refuses writes once the Operation is closed, but still lists', async () => {
		const { admin, operation, asset, pois } = await setUp()
		const stop = await admin.tour.addStop({ assetId: asset.id, poiId: pois[0].id })
		await db.update(operations).set({ status: 'CLOSED' }).where(eq(operations.id, operation.id))
		await expect(
			admin.tour.addStop({ assetId: asset.id, poiId: pois[1].id }),
		).rejects.toMatchObject({
			code: 'BAD_REQUEST',
		})
		await expect(admin.tour.removeStop({ id: stop.id })).rejects.toMatchObject({
			code: 'BAD_REQUEST',
		})
		await expect(admin.tour.deleteAll({ operationId: operation.id })).rejects.toMatchObject({
			code: 'BAD_REQUEST',
		})
		expect(await admin.tour.list({ operationId: operation.id })).toHaveLength(1)
	})

	// The crew is told, unless the author is part of it.
	it('notifies the crew of TOUR_UPDATED only when the author is not in it', async () => {
		const { operation, asset } = await setUp()
		const [crew] = await db
			.select({ userId: assignments.userId })
			.from(assignments)
			.where(eq(assignments.assetId, asset.id))
		const crewId = crew?.userId as string
		const entry = (authorId: string) => ({
			id: crypto.randomUUID(),
			operationId: operation.id,
			authorId,
			code: 'TOUR_UPDATED' as const,
			level: '2',
			targetType: 'asset',
			targetId: asset.id,
		})
		expect(await resolveRecipients(entry(crypto.randomUUID()))).toEqual([crewId])
		expect(await resolveRecipients(entry(crewId))).toEqual([])
	})

	it('cascades with the Moyen and the POI', async () => {
		const { admin, asset, other, pois } = await setUp()
		const gone = await admin.tour.addStop({ assetId: asset.id, poiId: pois[0].id })
		const kept = await admin.tour.addStop({ assetId: other.id, poiId: pois[1].id })
		await admin.poi.delete({ id: pois[1].id })
		await admin.asset.delete({ id: asset.id })
		expect(await db.select().from(tourStops).where(eq(tourStops.id, gone.id))).toHaveLength(0)
		expect(await db.select().from(tourStops).where(eq(tourStops.id, kept.id))).toHaveLength(0)
	})
})
