// Split from poi.integration.test.ts (same precedent as poi-assignment.integration.test.ts's
// own placeAndDispatch split, and poi-assignment-routing.integration.test.ts before it) — this
// file's `temporary POI visibility` suite pushed the shared file past its filesize-baseline
// entry.
//
// The visibility rule lives in `poi.list` alone: a POI is returned if it
// isn't `temporary`, or if some dispatch still actively targets it. `poi.create` doesn't
// expose `temporary` (only the transactional "poser et dépêcher" mutation sets it
// true at creation) — these tests flip the column directly to isolate the visibility rule
// from that mutation, which has its own test file
// (poi-assignment-place-and-dispatch.integration.test.ts).
import { db, eq, poiAssignments, pointsOfInterest, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	defaultPoiTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('temporary POI visibility', () => {
	async function markTemporary(poiId: string) {
		await db.update(pointsOfInterest).set({ temporary: true }).where(eq(pointsOfInterest.id, poiId))
	}

	it('hides a temporary POI with no active dispatch', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Temporary POI Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Point de passage',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		await markTemporary(poi.id)

		const listed = await caller.poi.list({ operationId: operation.id })
		expect(listed.map((p) => p.id)).not.toContain(poi.id)
	})

	it('shows a temporary POI while a dispatch actively targets it, hides it once that dispatch ends — without deleting its rows', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Destination',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		await markTemporary(poi.id)

		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		const whileActive = await caller.poi.list({ operationId: operation.id })
		expect(whileActive.map((p) => p.id)).toContain(poi.id)

		await caller.poiAssignment.unassign({ id: dispatch.id })
		const afterEnded = await caller.poi.list({ operationId: operation.id })
		expect(afterEnded.map((p) => p.id)).not.toContain(poi.id)

		// Never deleted: the row and its dispatch stay resolvable.
		const [poiRow] = await db.select().from(pointsOfInterest).where(eq(pointsOfInterest.id, poi.id))
		expect(poiRow).toBeDefined()
		const [assignmentRow] = await db
			.select()
			.from(poiAssignments)
			.where(eq(poiAssignments.id, dispatch.id))
		expect(assignmentRow).toBeDefined()
	})

	it('stays visible while at least one of two dispatches targeting it is still active', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset: asset1 } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const asset2 = await caller.asset.create({
			name: 'Ambulance 2',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: asset1.statusId,
		})
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Destination',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		await markTemporary(poi.id)

		const dispatch1 = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset1.id })
		await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset2.id })

		await caller.poiAssignment.unassign({ id: dispatch1.id })
		const stillOneActive = await caller.poi.list({ operationId: operation.id })
		expect(stillOneActive.map((p) => p.id)).toContain(poi.id)
	})

	it('never hides a non-temporary POI, regardless of dispatch state', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste de secours',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		await caller.poiAssignment.unassign({ id: dispatch.id })

		const listed = await caller.poi.list({ operationId: operation.id })
		expect(listed.map((p) => p.id)).toContain(poi.id)
	})

	it('poi.update({ temporary: false }) — "Conserver ce point" — makes it permanently visible', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Point de rassemblement improvisé',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		await markTemporary(poi.id)

		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		await caller.poi.update({ id: poi.id, temporary: false })
		await caller.poiAssignment.unassign({ id: dispatch.id })

		const listed = await caller.poi.list({ operationId: operation.id })
		expect(listed.map((p) => p.id)).toContain(poi.id)
	})

	it('keeps resolving the destination name for the Journal after the POI is hidden', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Destination temporaire',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		await markTemporary(poi.id)

		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		await caller.poiAssignment.unassign({ id: dispatch.id })

		// The POI is hidden from poi.list, but the Journal entry still resolves its name —
		// same "never delete" guarantee `poi_assignments`'s own history depends on.
		const hidden = await caller.poi.list({ operationId: operation.id })
		expect(hidden.map((p) => p.id)).not.toContain(poi.id)

		const entries = await waitFor(async () => {
			const rows = await caller.logEntry.list({ operationId: operation.id })
			return rows.some(
				(row) => row.code === 'POI_ASSIGNMENT_UNASSIGNED' && row.targetId === dispatch.id,
			)
				? rows
				: undefined
		})
		const entry = entries.find(
			(row) => row.code === 'POI_ASSIGNMENT_UNASSIGNED' && row.targetId === dispatch.id,
		)
		expect(entry?.targetLabel).toContain('Destination temporaire')
	})
})
