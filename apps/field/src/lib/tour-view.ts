// What "Ta tournée" shows, derived from `tour.list` (the Moyen's active
// Dépêche, then its POI planifiés) and the Operation's POI. Pure, so the rules that decide
// which button the crew sees live here, tested, and not in the component.
import { formatDistanceMeters, haversineDistanceMeters } from './geo'

export interface TourHead {
	// Null for a Dépêche toward another Moyen rather than a POI.
	poiId: string | null
	// An ISO string on the wire (no superjson transformer), truthy-only.
	arrivedAt: string | null
	// The Dépêche itself, so the crew can end it with « Retirer de ma tournée ».
	dispatchId?: string | null
}

export interface TourStopRow {
	id: string
	poiId: string
	rank: number
	pinned: boolean
	createdByUserId: string | null
}

export interface TourPoint {
	id: string
	name: string
	// A POI can exist without coordinates.
	lat: number | null
	lon: number | null
}

export type TourPhase =
	// Nothing to show: no Tournée, or a lone Dépêche still being driven (an ordinary
	// dispatch, whose existing code keeps its meaning).
	| 'hidden'
	// Rolling toward the head: "Je suis arrivé" lives on the existing destination sheet.
	| 'enRoute'
	// Head reached (or cancelled/absent) and a planned POI waits: "Naviguer vers le point suivant".
	| 'canAdvance'
	// Head reached and nothing planned after it: "Tournée terminée".
	| 'finished'

export type TourItemState = 'current' | 'reached' | 'next' | 'planned'

export interface TourItem {
	key: string
	rank: number
	poiId: string | null
	name: string | null
	state: TourItemState
	// Only planned stops carry one (the head is not a stop); needed to remove/reorder.
	stopId: string | null
	// Only the head still in progress carries one: « Retirer de ma tournée » ends that
	// Dépêche (`poiAssignment.unassign`). A head already reached has nothing left to end.
	dispatchId: string | null
	// Where a stop came from wins over « Épinglé »: « Ajouté » (somebody else's), then
	// « Épinglé ». The crew's own « Ajouter à ma tournée » carries no tag.
	tag: 'added' | 'pinned' | null
	// Straight line from the previous point (or from the crew's own fix for the first).
	distanceMeters: number | null
}

export interface TourView {
	phase: TourPhase
	items: TourItem[]
	// The first planned POI: what "Naviguer vers le point suivant" goes to.
	next: TourItem | null
}

interface BuildArgs {
	head: TourHead | null
	stops: readonly TourStopRow[]
	pois: ReadonlyMap<string, TourPoint>
	myUserId: string | null
	from: { lat: number; lon: number } | null
	// The Moyen has had planned POI behind its Dépêche at some point: only then is an
	// arrival at the head the end of a Tournée rather than an ordinary arrival.
	wasTour?: boolean
}

export function buildTourView({
	head,
	stops,
	pois,
	myUserId,
	from,
	wasTour = false,
}: BuildArgs): TourView {
	const ordered = [...stops].sort((a, b) => a.rank - b.rank)
	const phase = resolvePhase(head, ordered.length, wasTour)
	const items: TourItem[] = []
	let origin = from
	const pushItem = (
		poiId: string | null,
		state: TourItemState,
		stop: TourStopRow | null,
		useOwnFix: boolean,
		dispatchId: string | null = null,
	) => {
		const poi = poiId ? pois.get(poiId) : undefined
		const point = pointOf(poi)
		const reference = useOwnFix ? from : origin
		items.push({
			key: stop ? stop.id : `head-${poiId}`,
			rank: items.length + 1,
			poiId,
			name: poi?.name ?? null,
			state,
			stopId: stop?.id ?? null,
			dispatchId,
			tag: stop ? tagOf(stop, myUserId) : null,
			distanceMeters: point && reference ? haversineDistanceMeters(reference, point) : null,
		})
		origin = point ?? origin
	}

	if (head?.arrivedAt) pushItem(head.poiId, 'reached', null, true)
	else if (head) pushItem(head.poiId, 'current', null, true, head.dispatchId ?? null)
	for (const [index, stop] of ordered.entries()) {
		// After an arrival (or cancellation) the first planned POI is next; while rolling, it follows.
		const isNext = index === 0 && (phase === 'canAdvance' || !head)
		pushItem(stop.poiId, isNext ? 'next' : 'planned', stop, index === 0 && !head)
	}
	return { phase, items, next: items.find((item) => item.state === 'next') ?? null }
}

function pointOf(poi: TourPoint | undefined): { lat: number; lon: number } | null {
	return poi && poi.lat !== null && poi.lon !== null ? { lat: poi.lat, lon: poi.lon } : null
}

function resolvePhase(head: TourHead | null, stopCount: number, wasTour: boolean): TourPhase {
	if (stopCount > 0) return head && !head.arrivedAt ? 'enRoute' : 'canAdvance'
	if (!wasTour || !head) return 'hidden'
	// The last leg of a Tournée is still the Tournée: the strip goes at the end.
	return head.arrivedAt ? 'finished' : 'enRoute'
}

function tagOf(stop: TourStopRow, myUserId: string | null): TourItem['tag'] {
	if (stop.createdByUserId !== null && stop.createdByUserId !== myUserId) return 'added'
	return stop.pinned ? 'pinned' : null
}

export function distanceLabel(item: TourItem, language: string): string | null {
	return item.distanceMeters === null ? null : formatDistanceMeters(item.distanceMeters, language)
}

export interface TourChange {
	added: number
	removed: number
	reordered: boolean
}

// What changed between two snapshots, for the in-app « Tournée mise à jour » line. The previous
// head leaving, or a planned POI promoted to head (« Naviguer vers le point suivant »), is the
// normal course of a Tournée: neither added nor removed.
export function describeTourChange(
	prev: { head: TourHead | null; stops: readonly TourStopRow[] },
	next: { head: TourHead | null; stops: readonly TourStopRow[] },
): TourChange | null {
	const nextPoiIds = new Set<string | null>(next.stops.map((stop) => stop.poiId))
	if (next.head) nextPoiIds.add(next.head.poiId)
	const prevStops = [...prev.stops].sort((a, b) => a.rank - b.rank).map((stop) => stop.poiId)
	const nextStops = [...next.stops].sort((a, b) => a.rank - b.rank).map((stop) => stop.poiId)
	const prevSet = new Set<string | null>(prevStops)
	if (prev.head) prevSet.add(prev.head.poiId)

	const added = nextStops.filter((poiId) => !prevSet.has(poiId)).length
	const removed = prevStops.filter((poiId) => !nextPoiIds.has(poiId)).length
	const kept = nextStops.filter((poiId) => prevStops.includes(poiId))
	const keptBefore = prevStops.filter((poiId) => nextStops.includes(poiId))
	const reordered = kept.some((poiId, index) => poiId !== keptBefore[index])
	if (added === 0 && removed === 0 && !reordered) return null
	return { added, removed, reordered }
}

// What `buildTourView` needs to know about the past, kept across renders by `useMyTour`.
export interface TourMemory {
	assetId: string | null
	// True once planned POI stood behind the Dépêche; only then is an arrival "Tournée terminée".
	wasTour: boolean
	headPoiId: string | null
	stopCount: number
}

export const EMPTY_TOUR_MEMORY: TourMemory = {
	assetId: null,
	wasTour: false,
	headPoiId: null,
	stopCount: 0,
}

// A finished Tournée must not colour what follows: with no Dépêche and no stops, or a different
// lone Dépêche (head changed while no stop was consumed), the next arrival is ordinary. A head
// that changes because the last stop became the head is the Tournée still running.
export function nextTourMemory(
	previous: TourMemory,
	assetId: string | null,
	head: TourHead | null,
	stopCount: number,
): TourMemory {
	const headPoiId = head?.poiId ?? null
	if (assetId !== previous.assetId) {
		return { assetId, wasTour: stopCount > 0, headPoiId, stopCount }
	}
	let wasTour = previous.wasTour
	if (stopCount > 0) wasTour = true
	else if (!head) wasTour = false
	else if (previous.stopCount === 0 && headPoiId !== previous.headPoiId) wasTour = false
	return { assetId, wasTour, headPoiId, stopCount }
}
