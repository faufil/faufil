import { type AssetTypeProfile, type MapMeasureRow, haversineDistanceMeters } from '@faufil/domain'

// The « Entre moyens » tab toward « Tous les moyens », without React: which
// Moyen is nearest to each, and what every line between two Moyens measures.

export type BetweenMode = 'crow' | 'travel'

// A Moyen shown on the map with its last real position: never the ghost point.
export type BetweenAsset = {
	id: string
	name: string
	lat: number
	lon: number
	// The position is no longer up to date (« Vu il y a … »).
	stale: boolean
	seenAt?: Date
	profile?: AssetTypeProfile
}

// The server's answer: row `i` holds the trips from `assetIds[i]` to each of `assetIds`.
export type TravelMatrix = { assetIds: string[]; rows: MapMeasureRow[] }

// `pending`: waiting for the server. `noRoute`: a drone or a boat, straight line only.
// `noPath`: no way between the two. `unavailable`: no route service for this Moyen.
export type LinkState = 'ok' | 'pending' | 'noRoute' | 'noPath' | 'unavailable'

export type BetweenLink = {
	from: BetweenAsset
	to: BetweenAsset
	// Metres as the crow flies, seconds in travel time; `null` unless `ok`.
	value: number | null
	state: LinkState
	stale: boolean
	slopeIgnored: boolean
	avoidIgnored: boolean
}

export type NearestRow = {
	from: BetweenAsset
	to: BetweenAsset | null
	link: BetweenLink | null
}

// Beyond this, only the line toward each Moyen's nearest is drawn.
export const MAX_ASSETS_WITH_ALL_LINES = 40

function link(
	from: BetweenAsset,
	to: BetweenAsset,
	value: Pick<BetweenLink, 'value' | 'state'> & Partial<BetweenLink>,
): BetweenLink {
	const stale = from.stale || to.stale
	return { from, to, slopeIgnored: false, avoidIgnored: false, stale, ...value }
}

function travelLink(from: BetweenAsset, to: BetweenAsset, matrix: TravelMatrix | null) {
	const row = matrix?.rows[matrix.assetIds.indexOf(from.id)]
	const column = matrix?.assetIds.indexOf(to.id) ?? -1
	if (!row || column < 0) return link(from, to, { value: null, state: 'pending' })
	if (row.status === 'no_profile') return link(from, to, { value: null, state: 'noRoute' })
	if (row.status === 'unavailable') return link(from, to, { value: null, state: 'unavailable' })
	const trip = row.trips[column]
	const flags = { slopeIgnored: row.slopeIgnored, avoidIgnored: row.avoidIgnored }
	return trip
		? link(from, to, { value: trip.durationSeconds, state: 'ok', ...flags })
		: link(from, to, { value: null, state: 'noPath', ...flags })
}

function linkBetween(
	mode: BetweenMode,
	from: BetweenAsset,
	to: BetweenAsset,
	matrix: TravelMatrix | null,
): BetweenLink {
	if (mode === 'travel') return travelLink(from, to, matrix)
	return link(from, to, { value: haversineDistanceMeters(from, to), state: 'ok' })
}

// From one Moyen toward every other, in the order of `assets`.
export function linksFrom(
	mode: BetweenMode,
	assets: BetweenAsset[],
	matrix: TravelMatrix | null,
	fromId: string,
): BetweenLink[] {
	const from = assets.find((asset) => asset.id === fromId)
	if (!from) return []
	return assets.flatMap((to) => (to.id === fromId ? [] : [linkBetween(mode, from, to, matrix)]))
}

// Without a value, what to say instead: the row's own reason first, then « … » while
// anything is awaited, then « no path ».
const FALLBACK_ORDER: LinkState[] = ['noRoute', 'unavailable', 'pending', 'noPath']

function nearestLink(links: BetweenLink[]): BetweenLink | null {
	let best: BetweenLink | null = null
	for (const candidate of links) {
		if (candidate.state !== 'ok' || candidate.value == null) continue
		if (!best || candidate.value < (best.value ?? Number.POSITIVE_INFINITY)) best = candidate
	}
	if (best) return best
	for (const state of FALLBACK_ORDER) {
		const found = links.find((candidate) => candidate.state === state)
		if (found) return found
	}
	return null
}

function compareRows(a: NearestRow, b: NearestRow): number {
	const [va, vb] = [a.link?.value ?? null, b.link?.value ?? null]
	if (va !== vb) {
		if (va == null) return 1
		if (vb == null) return -1
		return va - vb
	}
	return a.from.name.localeCompare(b.from.name)
}

// For each Moyen, its nearest and the value toward it, the nearest pairs first. A Moyen
// without a value comes last, with the reason.
export function betweenSummary(
	mode: BetweenMode,
	assets: BetweenAsset[],
	matrix: TravelMatrix | null,
): { nearest: NearestRow[] } {
	const nearest = assets.map((from): NearestRow => {
		const best = nearestLink(linksFrom(mode, assets, matrix, from.id))
		const to = best?.state === 'ok' ? best.to : null
		return { from, to, link: best }
	})
	return { nearest: nearest.sort(compareRows) }
}

// The thin lines: every pair once, none beyond 40 Moyens.
export function drawnPairs(assets: BetweenAsset[]): [BetweenAsset, BetweenAsset][] {
	if (assets.length > MAX_ASSETS_WITH_ALL_LINES) return []
	return assets.flatMap((from, index) =>
		assets.slice(index + 1).map((to): [BetweenAsset, BetweenAsset] => [from, to]),
	)
}

// Travel time is asked again only once a Moyen moved past 50 m on foot or 200 m by vehicle
// since the last request, or one was never sent.
const MOVE_METERS = { pedestrian: 50, other: 200 }

export function movedEnough(
	assets: BetweenAsset[],
	sent: ReadonlyMap<string, { lat: number; lon: number }>,
): boolean {
	return assets.some((asset) => {
		const before = sent.get(asset.id)
		if (!before) return true
		const limit = asset.profile === 'pedestrian' ? MOVE_METERS.pedestrian : MOVE_METERS.other
		return haversineDistanceMeters(before, asset) > limit
	})
}
