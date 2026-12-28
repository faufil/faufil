import { type AssetStatusCode, haversineDistanceMeters } from '@faufil/domain'

import { LAST_SEEN_WARNING_MS } from './moyen-secondary-line'

// The two lists a coordinator picks from when sending a Moyen somewhere: « Dépêcher
// un Moyen » on an Alerte, and « Envoyer vers un POI ». Nearest first, by straight-line
// distance, from the positions the map already holds.

interface Point {
	lat: number
	lon: number
}

export interface PositionAt extends Point {
	// ISO string, as it comes over tRPC.
	lastCapturedAt: string
}

// Why a Moyen is put at the end of « Dépêcher un Moyen ».
export type SetAsideReason = 'unavailable' | 'outOfService' | 'noRecentPosition'

export interface DispatchCandidate<A> {
	asset: A
	// Null when the Moyen or the target has no position to measure from.
	distanceMeters: number | null
	setAside: SetAsideReason | null
}

function byName(locale: string) {
	return (a: { name: string }, b: { name: string }) =>
		a.name.localeCompare(b.name, locale, { sensitivity: 'base' })
}

// Distance first (a missing one after every known one), then name, so the order is stable.
function byDistanceThenName<T extends { distanceMeters: number | null }>(
	nameOf: (item: T) => { name: string },
	locale: string,
) {
	const names = byName(locale)
	return (a: T, b: T) => {
		if (a.distanceMeters !== b.distanceMeters) {
			if (a.distanceMeters === null) return 1
			if (b.distanceMeters === null) return -1
			return a.distanceMeters - b.distanceMeters
		}
		return names(nameOf(a), nameOf(b))
	}
}

// A position older than this is « not recent »: the same 10 minutes after which a Moyen's
// card stops showing a distance (moyen-secondary-line.ts).
export function isRecent(position: PositionAt | undefined, now: number): position is PositionAt {
	return (
		position !== undefined &&
		now - new Date(position.lastCapturedAt).getTime() < LAST_SEEN_WARNING_MS
	)
}

function setAsideReason(
	statusCode: AssetStatusCode | null | undefined,
	recent: boolean,
): SetAsideReason | null {
	if (statusCode === 'unavailable') return 'unavailable'
	if (statusCode === 'out_of_service') return 'outOfService'
	return recent ? null : 'noRecentPosition'
}

// « Dépêcher un Moyen »: every other Moyen, nearest to the one in Alerte first. A Moyen
// Indisponible, Hors service or without a recent position stays in the list, after the
// others, with its reason. Without a target position, no distance and the order is by name.
export function rankDispatchCandidates<A extends { id: string; name: string }>({
	assets,
	targetAssetId,
	target,
	positionOf,
	statusCodeOf,
	now,
	locale,
}: {
	assets: readonly A[]
	targetAssetId: string
	target: Point | null
	positionOf: (assetId: string) => PositionAt | undefined
	statusCodeOf: (asset: A) => AssetStatusCode | null | undefined
	now: number
	locale: string
}): DispatchCandidate<A>[] {
	const candidates = assets
		.filter((asset) => asset.id !== targetAssetId)
		.map((asset): DispatchCandidate<A> => {
			const position = positionOf(asset.id)
			const recent = isRecent(position, now)
			return {
				asset,
				distanceMeters: recent && target ? haversineDistanceMeters(position, target) : null,
				setAside: setAsideReason(statusCodeOf(asset), recent),
			}
		})
	const order = byDistanceThenName<DispatchCandidate<A>>((c) => c.asset, locale)
	return [
		...candidates.filter((c) => c.setAside === null).sort(order),
		...candidates.filter((c) => c.setAside !== null).sort(order),
	]
}

export interface RankedDestination<T> {
	item: T
	distanceMeters: number | null
}

// « Envoyer vers un POI »: the destinations nearest to the Moyen sent first. Without a
// position for the Moyen, or for a destination, that one has no distance and goes after
// the measured ones, by name.
export function rankDestinations<T extends { name: string }>(
	items: readonly T[],
	from: Point | null,
	pointOf: (item: T) => Point | null,
	locale: string,
): RankedDestination<T>[] {
	return items
		.map((item) => {
			const point = pointOf(item)
			return {
				item,
				distanceMeters: from && point ? haversineDistanceMeters(from, point) : null,
			}
		})
		.sort(byDistanceThenName<RankedDestination<T>>((d) => d.item, locale))
}
