import { type MapMeasureTowardTarget, haversineDistanceMeters } from '@faufil/domain'

import type { BetweenAsset, BetweenMode, LinkState } from './between-assets-model'
import type { MeasureLookup } from './measure-model'

// « Entre moyens » toward one target: who arrives first. Without React.

export type LatLon = { lat: number; lon: number }

// « Tous les moyens », « Point sur la carte » (`at` is null until the click), a POI, a Moyen.
export type MeasureTarget =
	| { kind: 'all' }
	| { kind: 'point'; at: LatLon | null }
	| { kind: 'poi'; id: string }
	| { kind: 'asset'; id: string }

// As it crosses the wire, without the position date the list does not read.
export type TowardEntry = DistributiveOmit<MapMeasureTowardTarget, 'positionAt'>
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

export type TowardRow = {
	asset: BetweenAsset
	state: Exclude<LinkState, 'pending'>
	// Seconds in travel time, metres as the crow flies; `null` unless `ok`.
	value: number | null
	// What a drone or a boat shows instead.
	crowMeters: number
	geometry: [number, number][] | null
	slopeIgnored: boolean
	avoidIgnored: boolean
}

// Reachable first, the fastest first; then no path, then not computed, then the drones.
const RANK: Record<TowardRow['state'], number> = { ok: 0, noPath: 1, unavailable: 2, noRoute: 3 }

function compareRows(a: TowardRow, b: TowardRow): number {
	const rank = RANK[a.state] - RANK[b.state]
	if (rank !== 0) return rank
	const value =
		a.state === 'noRoute' ? a.crowMeters - b.crowMeters : (a.value ?? 0) - (b.value ?? 0)
	return value !== 0 ? value : a.asset.name.localeCompare(b.asset.name)
}

function travelRow(asset: BetweenAsset, crowMeters: number, entry: TowardEntry): TowardRow {
	const base = { asset, crowMeters, value: null, geometry: null, slopeIgnored: false }
	if (entry.status === 'no_profile') return { ...base, state: 'noRoute', avoidIgnored: false }
	if (entry.status === 'unavailable') return { ...base, state: 'unavailable', avoidIgnored: false }
	const flags = { slopeIgnored: entry.slopeIgnored, avoidIgnored: entry.avoidIgnored }
	if (!entry.trip) return { ...base, ...flags, state: 'noPath' }
	const geometry = entry.geometry?.coordinates ?? null
	return { ...base, ...flags, state: 'ok', value: entry.trip.durationSeconds, geometry }
}

// The rows of the list, ranked. In travel time, only the Moyens the server ranked so far
// (`entries`, page after page); as the crow flies, every Moyen.
export function towardRows(input: {
	mode: BetweenMode
	assets: BetweenAsset[]
	at: LatLon
	entries: TowardEntry[] | null
	targetAssetId?: string
}): TowardRow[] {
	const { at, entries } = input
	const assets = input.assets.filter((asset) => asset.id !== input.targetAssetId)
	if (input.mode === 'crow') {
		return assets
			.map((asset): TowardRow => {
				const crowMeters = haversineDistanceMeters(asset, at)
				const flags = { slopeIgnored: false, avoidIgnored: false }
				return { asset, crowMeters, value: crowMeters, state: 'ok', geometry: null, ...flags }
			})
			.sort(compareRows)
	}
	const byId = new Map(assets.map((asset) => [asset.id, asset]))
	return (entries ?? [])
		.flatMap((entry) => {
			const asset = byId.get(entry.assetId)
			return asset ? [travelRow(asset, haversineDistanceMeters(asset, at), entry)] : []
		})
		.sort(compareRows)
}

// Where the target is. `null`: the point waits for its click. `gone`: the POI or the Moyen
// was deleted, archived or lost its position, the tab goes back to « Tous les moyens ».
export function resolveTarget(
	target: Exclude<MeasureTarget, { kind: 'all' }>,
	lookup: MeasureLookup,
): LatLon | null | 'gone' {
	if (target.kind === 'point') return target.at
	const found = target.kind === 'poi' ? lookup.poi(target.id) : lookup.asset(target.id)
	return found ? { lat: found.lat, lon: found.lon } : 'gone'
}

// While the pointer is on the list, the rows keep the order shown (`shownIds`): a row never
// jumps away from under it. A Moyen new to the list comes last.
export function holdOrder(rows: TowardRow[], shownIds: readonly string[]): TowardRow[] {
	const place = new Map(shownIds.map((id, index) => [id, index]))
	const at = (row: TowardRow) => place.get(row.asset.id) ?? Number.POSITIVE_INFINITY
	return [...rows].sort((a, b) => at(a) - at(b))
}
