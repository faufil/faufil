import { and, db, eq, inArray, pointsOfInterest } from '@faufil/db'
import type { DistributionEvaluatedOrder } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { type Vehicle, exclusionOf, loadVehicleInputs, runOrder } from './distribution-planner'

// « Nouveau routage », étape 2: the order a person dragged into a
// Tournée, summarized as it is. Same loading as a proposal (frozen head, zones évitées), no
// improvement pass. Writes nothing; `applyProposal` writes the order shown.

export async function evaluateTourOrder(params: {
	operationId: string
	assetId: string
	poiIds: string[]
	now?: Date
}): Promise<DistributionEvaluatedOrder> {
	const { operationId, assetId, poiIds } = params
	const now = (params.now ?? new Date()).getTime()
	if (new Set(poiIds).size !== poiIds.length) {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'Each POI may appear once' })
	}
	const inputs = await loadVehicleInputs(operationId, [assetId])
	const row = inputs.assetRows[0]
	if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Moyen not in this Operation' })
	const head = inputs.heads[0] ?? null
	if (head?.poiId && poiIds.includes(head.poiId)) {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'The active Dépêche is not reordered' })
	}

	const poiRows = await db
		.select()
		.from(pointsOfInterest)
		.where(
			and(
				eq(pointsOfInterest.operationId, operationId),
				inArray(pointsOfInterest.id, head?.poiId ? [...poiIds, head.poiId] : poiIds),
			),
		)
	const poiById = new Map(poiRows.map((poi) => [poi.id, poi]))
	if (poiIds.some((poiId) => !poiById.has(poiId))) {
		throw new TRPCError({ code: 'NOT_FOUND', message: 'A POI is not in this Operation' })
	}

	const position = inputs.positions[0]
	if (!position || exclusionOf(row, position)) return { status: 'unavailable' }
	const vehicle: Vehicle = {
		assetId,
		profile: row.profile,
		position: { lat: position.lat, lon: position.lon },
		head,
		stops: inputs.stops,
	}
	const { result, unavailable } = await runOrder({
		operationId,
		vehicles: [vehicle],
		pinnedOf: () => poiIds.map((poiId) => ({ poiId })),
		freePois: [],
		poiById,
		keepOrder: true,
	})
	const tour = result.tours[0]
	if (unavailable.size > 0 || !tour) return { status: 'unavailable' }
	return {
		status: 'ok',
		stops: tour.stopKeys.map((poiId, index) => {
			const eta = tour.etaSeconds[index]
			return { poiId, eta: eta === null || eta === undefined ? null : new Date(now + eta * 1000) }
		}),
		totalDurationSeconds: tour.totalDurationSeconds,
		totalDistanceMeters: tour.totalDistanceMeters,
	}
}
