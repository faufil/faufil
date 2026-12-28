// "poser et dépêcher": the transactional core behind the map's "Aller ici"
// (no POI under the cursor) and Alt+clic droit gestures. Split out of
// `routers/poi-assignment.ts`, same precedent as `temporary-asset.ts`'s
// `createTemporaryAssetForUserTx` — a reusable piece of business logic that runs inside
// the caller's own transaction, not tRPC plumbing.
//
// The reason this has to be one transaction: between a plain `poi.create`
// and a follow-up `poiAssignment.assign`, the POI would exist, `temporary`, with no
// dispatch yet targeting it — already invisible by `poi.list`'s own visibility rule. A
// network failure at that exact instant would leave a POI in the database that no
// interface can show, and therefore neither fix nor remove.
import { assets, type db, eq, poiAssignments, poiTypes, pointsOfInterest } from '@faufil/db'
import { generateId } from '@faufil/domain'
import type { PlaceTemporaryPoiAndDispatchInput } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { requireEntityInOperation, requireRow } from './db-helpers'
import { endActiveDispatch, lockAssetDispatch } from './subject-locks'
import { keepTourAroundDirectDispatch } from './tour-gestures'

// The transaction handle drizzle passes to `db.transaction(async (tx) => …)` — same
// alias as `temporary-asset.ts`'s own `DbTransaction`.
type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export interface PlaceTemporaryPoiAndDispatchAssignment {
	assignment: typeof poiAssignments.$inferSelect
	assetName: string
	// The Tournée's Journal notice, logged by the caller after commit.
	tourNotice?: string | null
}

export interface PlaceTemporaryPoiAndDispatchResult {
	poi: typeof pointsOfInterest.$inferSelect
	assignments: PlaceTemporaryPoiAndDispatchAssignment[]
	// -style replay: true when `input.id` already named an existing POI
	// (of this same Operation) — the whole transaction below is skipped and the state
	// created by the first attempt is returned as-is. The caller must not re-log,
	// re-emit or re-trigger route computation in that case (see `placeAndDispatch`'s
	// own comment) — a resend reaching us twice must never turn one dispatch into two
	// Journal entries for every crew watching.
	isReplay: boolean
}

// Runs entirely inside the caller's transaction: creates a `temporary` POI at the given
// coordinates, then dispatches every listed Asset to it — same exclusivity ("close the
// existing active dispatch, then insert") as `poiAssignment.assign`'s own poiId branch,
// reused rather than reimplemented (this ticket's own requirement: "réutilise le corps
// de poiAssignment.assign, pas une seconde implémentation").
export async function placeTemporaryPoiAndDispatchTx(
	tx: DbTransaction,
	input: PlaceTemporaryPoiAndDispatchInput,
): Promise<PlaceTemporaryPoiAndDispatchResult> {
	const poiId = input.id ?? generateId()
	// Every Moyen first, in one ordered pass: a resend racing its first attempt
	// waits here, then finds the POI below and replays.
	await lockAssetDispatch(tx, input.assetIds)

	// Idempotency (the same discipline as the outbox): a resend after an
	// unknown outcome must land on the same POI and the same dispatches, never a second
	// point. Checked by id alone — the whole point being created here previously
	// invisible, there's no user-facing "this POI already exists, pick another" case to
	// guard against beyond the cross-Operation guess below.
	const [existingPoi] = await tx
		.select()
		.from(pointsOfInterest)
		.where(eq(pointsOfInterest.id, poiId))
	if (existingPoi) {
		// A supplied id that collides with a POI of another Operation is NOT a replay —
		// same guard as `poi.create`'s own.
		if (existingPoi.operationId !== input.operationId) {
			throw new TRPCError({ code: 'CONFLICT', message: 'POI id already used elsewhere.' })
		}
		const existingAssignments = await tx
			.select({ assignment: poiAssignments, assetName: assets.name })
			.from(poiAssignments)
			.innerJoin(assets, eq(assets.id, poiAssignments.assetId))
			.where(eq(poiAssignments.poiId, poiId))
		return { poi: existingPoi, assignments: existingAssignments, isReplay: true }
	}

	// Same default-from-Type as `poi.create`: a temporary POI is, in every
	// other respect, an ordinary POI. The Type must belong to
	// this Operation, the check `poi.create` itself now runs.
	const poiType = await requireEntityInOperation(
		tx.select().from(poiTypes).where(eq(poiTypes.id, input.poiTypeId)),
		input.operationId,
	)
	const dangerous = poiType.dangerous

	const [insertedPoi] = await tx
		.insert(pointsOfInterest)
		.values({
			id: poiId,
			operationId: input.operationId,
			name: input.name,
			poiTypeId: input.poiTypeId,
			lat: input.lat,
			lon: input.lon,
			dangerous,
			temporary: true,
			// PC-only gesture (map context menu / Alt+clic droit) — no field-creation
			// door involved, same as every other PC-placed POI.
			createdByUserId: null,
		})
		.returning()
	const poi = requireRow(insertedPoi)

	const assignments: PlaceTemporaryPoiAndDispatchAssignment[] = []
	for (const assetId of input.assetIds) {
		// Each dispatched Asset must belong to this Operation:
		// the check `poiAssignment.assign` itself now runs on its own assetId.
		const asset = await requireEntityInOperation(
			tx.select().from(assets).where(eq(assets.id, assetId)),
			input.operationId,
		)

		// A Moyen with a Tournée keeps it around the detour.
		const tourNotice = await keepTourAroundDirectDispatch(tx, {
			assetId,
			operationId: input.operationId,
			newPoiId: poi.id,
		})

		// An Asset has 0 or 1 active destination at a time — same exclusivity
		// `poiAssignment.assign` enforces on the Asset side.
		await endActiveDispatch(tx, assetId)

		const [insertedAssignment] = await tx
			.insert(poiAssignments)
			.values({
				id: generateId(),
				operationId: input.operationId,
				poiId: poi.id,
				assetId,
			})
			.returning()
		assignments.push({
			assignment: requireRow(insertedAssignment),
			assetName: asset.name,
			tourNotice,
		})
	}

	return { poi, assignments, isReplay: false }
}
