// « Nouveau routage », étape 2: an order changed by hand inside one
// Tournée, laid over the proposal. Pure: the dialog, the list, the map and « Appliquer »
// all read the proposal this returns, so they can't disagree.
import type { ProposalInput } from './distribution-selection'

// The times of a hand-made order: asked for, known, or impossible to compute.
export type OrderTimes =
	| { status: 'pending' }
	| { status: 'failed' }
	| {
			status: 'ok'
			etas: ReadonlyMap<string, Date | string | null>
			durationSeconds: number
			distanceMeters: number
	  }

export interface ManualOrder {
	poiIds: string[]
	times: OrderTimes
}

type ProposedTour = ProposalInput['tours'][number]

// Against the Tournée as it stood when the proposal was computed, like the server does:
// « Déplacé » when the rank differs. A POI new to this Tournée stays « Ajouté ».
function changeOf(
	stop: ProposedTour['stops'][number],
	index: number,
	previous: readonly string[],
): ProposedTour['stops'][number]['change'] {
	if (stop.change === 'added') return 'added'
	return previous.indexOf(stop.poiId) === index ? 'kept' : 'moved'
}

function reorderedTour(
	tour: ProposedTour,
	order: ManualOrder,
	previous: readonly string[],
): ProposedTour {
	const byPoi = new Map(tour.stops.map((stop) => [stop.poiId, stop]))
	// An order that no longer matches the proposal's stops is ignored rather than half-applied.
	if (
		order.poiIds.length !== tour.stops.length ||
		order.poiIds.some((poiId) => !byPoi.has(poiId))
	) {
		return tour
	}
	const { times } = order
	return {
		...tour,
		stops: order.poiIds.map((poiId, index) => {
			const stop = byPoi.get(poiId) as ProposedTour['stops'][number]
			return {
				...stop,
				change: changeOf(stop, index, previous),
				eta: times.status === 'ok' ? (times.etas.get(poiId) ?? null) : null,
			}
		}),
		totalDurationSeconds: times.status === 'ok' ? times.durationSeconds : null,
		totalDistanceMeters: times.status === 'ok' ? times.distanceMeters : null,
	}
}

export function withManualOrders<T extends ProposalInput>(
	proposal: T,
	orders: ReadonlyMap<string, ManualOrder>,
	previous: ReadonlyMap<string, readonly string[]>,
): T {
	if (orders.size === 0) return proposal
	return {
		...proposal,
		tours: proposal.tours.map((tour) => {
			const order = orders.get(tour.assetId)
			return order ? reorderedTour(tour, order, previous.get(tour.assetId) ?? []) : tour
		}),
	}
}
