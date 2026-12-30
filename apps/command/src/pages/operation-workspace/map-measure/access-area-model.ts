import {
	MAP_MEASURE_AREA_MAX_ASSETS,
	MAP_MEASURE_AREA_MAX_DURATIONS,
	type MapMeasureAreaMinutes,
} from '@faufil/domain'

import type { RouterOutputs } from '@/lib/trpc'

import type { BetweenAsset } from './between-assets-model'

// The « Zone d'accès » tab without React: the durations, the Moyens ticked, and what
// the map draws from the server's answer.

export type AreaMinutes = MapMeasureAreaMinutes
type Ring = [number, number][]
type PolygonCoords = Ring[]
// As it crosses the wire: `positionAt` arrives as a string.
export type AccessAreasResult = RouterOutputs['mapMeasure']['accessAreas']
type Union = AccessAreasResult['unions'][number]

// Choosing a fourth duration takes out the oldest one; the last one stays.
export function pickMinutes(current: AreaMinutes[], minutes: AreaMinutes): AreaMinutes[] {
	if (current.includes(minutes)) {
		return current.length > 1 ? current.filter((m) => m !== minutes) : current
	}
	return [...current, minutes].slice(-MAP_MEASURE_AREA_MAX_DURATIONS)
}

// `none`: a drone or a boat, which has no itinerary.
export type AreaKind = 'foot' | 'vehicle' | 'none'

export function areaKind(asset: Pick<BetweenAsset, 'profile'>): AreaKind {
	if (asset.profile === 'aerial' || asset.profile === 'nautical') return 'none'
	return asset.profile === 'pedestrian' ? 'foot' : 'vehicle'
}

export const canHaveArea = (asset: Pick<BetweenAsset, 'profile'>) => areaKind(asset) !== 'none'

// Ticked Moyens still on the map and with an itinerary, in the list's order.
export function askedIds(assets: BetweenAsset[], checked: ReadonlySet<string>): string[] {
	return assets.filter((asset) => checked.has(asset.id) && canHaveArea(asset)).map(({ id }) => id)
}

// A Moyen touched on the map may be a drone, a boat or a Moyen the list does not show:
// it is never ticked, so it takes no place under the limit.
export function toggleChecked(
	checked: ReadonlySet<string>,
	id: string,
	assets: BetweenAsset[],
): Set<string> {
	const next = new Set(checked)
	if (next.has(id)) next.delete(id)
	else {
		const asset = assets.find((a) => a.id === id)
		const room = askedIds(assets, checked).length < MAP_MEASURE_AREA_MAX_ASSETS
		if (asset && canHaveArea(asset) && room) next.add(id)
	}
	return next
}

// « Tout cocher »: the first 30 that can have a zone.
export function checkAll(assets: BetweenAsset[]): Set<string> {
	return new Set(
		assets
			.filter(canHaveArea)
			.slice(0, MAP_MEASURE_AREA_MAX_ASSETS)
			.map(({ id }) => id),
	)
}

// `idle`: not ticked. `pending`: a zone is still computed. `unavailable`: one could not be.
export type AreaRowState = 'idle' | 'pending' | 'ok' | 'unavailable'
export type AreaRow = {
	asset: BetweenAsset
	kind: AreaKind
	checked: boolean
	// The limit is reached, or the Moyen has no itinerary.
	disabled: boolean
	state: AreaRowState
	avoidIgnored: boolean
}

function stateOf(area: AccessAreasResult['assets'][number] | undefined): AreaRowState {
	if (!area) return 'pending'
	if (area.status === 'no_profile') return 'unavailable'
	if (area.areas.some((a) => a.status === 'unavailable')) return 'unavailable'
	if (area.areas.some((a) => a.status === 'pending')) return 'pending'
	return 'ok'
}

export function areaRows(
	assets: BetweenAsset[],
	checked: ReadonlySet<string>,
	result: AccessAreasResult | null,
): AreaRow[] {
	const byId = new Map(result?.assets.map((area) => [area.assetId, area]))
	const full = askedIds(assets, checked).length >= MAP_MEASURE_AREA_MAX_ASSETS
	return assets.map((asset) => {
		const kind = areaKind(asset)
		const isChecked = checked.has(asset.id) && kind !== 'none'
		const area = byId.get(asset.id)
		return {
			asset,
			kind,
			checked: isChecked,
			disabled: kind === 'none' || (full && !isChecked),
			state: isChecked ? stateOf(area) : 'idle',
			avoidIgnored:
				area?.status === 'ok' && area.areas.some((a) => a.status === 'ok' && a.avoidIgnored),
		}
	})
}

// On a phone, the Moyens ticked when the tab opened come first, in the list's order.
export function checkedFirst(rows: AreaRow[], first: ReadonlySet<string>): AreaRow[] {
	if (first.size === 0) return rows
	const top = rows.filter((row) => first.has(row.asset.id))
	return [...top, ...rows.filter((row) => !first.has(row.asset.id))]
}

// What a tooltip says on a desktop, written under the list on a phone when it applies.
export type AreaNote = 'areaLimit' | 'slopeIgnored' | 'avoidIgnored'

export function areaNotes(rows: AreaRow[]): AreaNote[] {
	const checked = rows.filter((row) => row.checked)
	const notes: AreaNote[] = []
	if (rows.some((row) => row.disabled && row.kind !== 'none')) notes.push('areaLimit')
	if (checked.some((row) => row.kind === 'foot')) notes.push('slopeIgnored')
	if (checked.some((row) => row.avoidIgnored)) notes.push('avoidIgnored')
	return notes
}

// « 12 sur 30 »: the Moyens whose every zone came back, out of those asked.
export function areaProgress(rows: AreaRow[]): { done: number; total: number } {
	const asked = rows.filter((row) => row.checked)
	return { done: asked.filter((row) => row.state !== 'pending').length, total: asked.length }
}

// The whole world, as one ring: what lies outside a zone is cut from it.
const WORLD: Ring = [
	[-180, -85],
	[180, -85],
	[180, 85],
	[-180, 85],
	[-180, -85],
]

function polygonsOf(geometry: NonNullable<Union['geometry']>): PolygonCoords[] {
	return geometry.type === 'Polygon'
		? [geometry.coordinates as PolygonCoords]
		: geometry.coordinates
}

function inRing([x, y]: [number, number], ring: Ring): boolean {
	let inside = false
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i] as [number, number]
		const [xj, yj] = ring[j] as [number, number]
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
	}
	return inside
}

function ringArea(ring: Ring): number {
	let twice = 0
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i] as [number, number]
		const [xj, yj] = ring[j] as [number, number]
		twice += (xj + xi) * (yj - yi)
	}
	return Math.abs(twice) / 2
}

// Outside a zone: the world with each outer ring cut out, and each hole of a zone,
// itself cut where another zone lies inside it. A hole stays dark: it is out of reach.
// A zone inside a hole is cut from that hole only, the innermost one when holes nest:
// a ring cut from two parts, or a hole inside a hole, makes a polygon the map fills wrongly.
export function outsideOf(geometry: NonNullable<Union['geometry']>): PolygonCoords[] {
	const polygons = polygonsOf(geometry)
	const holes = polygons.flatMap((polygon) => polygon.slice(1))
	const islandsOf = new Map<Ring, Ring[]>(holes.map((hole) => [hole, []]))
	const top: Ring[] = []
	for (const polygon of polygons) {
		const outer = polygon[0] as Ring
		const around = holes
			.filter((hole) => inRing(outer[0] as [number, number], hole))
			.sort((a, b) => ringArea(a) - ringArea(b))[0]
		if (around) islandsOf.get(around)?.push(outer)
		else top.push(outer)
	}
	return [[WORLD, ...top], ...holes.map((hole) => [hole, ...(islandsOf.get(hole) ?? [])])]
}

// The shade, drawn only once every zone is back: a provisional hole would read as a real one.
// One layer per duration, stacked: each step further is darker than the previous one.
export function shadeGeoJSON(unions: Union[]): GeoJSON.FeatureCollection | null {
	if (unions.length === 0 || unions.some((union) => !union.complete)) return null
	const features = unions.flatMap((union): GeoJSON.Feature[] =>
		union.geometry
			? [
					{
						type: 'Feature',
						properties: { minutes: union.minutes },
						geometry: { type: 'MultiPolygon', coordinates: outsideOf(union.geometry) },
					},
				]
			: [],
	)
	return features.length > 0 ? { type: 'FeatureCollection', features } : null
}

// The northernmost point of a ring: where the duration is written, as on the mockup.
function topOf(ring: Ring): [number, number] {
	return ring.reduce((top, point) => (point[1] > top[1] ? point : top), ring[0] as [number, number])
}

export type AreaContour = { minutes: AreaMinutes; label: [number, number] }

// One Moyen's zones as lines, each with its duration written at its top; `onlyLargest`:
// the hovered Moyen among several shows its widest zone only.
export function contoursOf(
	result: AccessAreasResult | null,
	assetId: string,
	onlyLargest = false,
): { lines: GeoJSON.FeatureCollection; labels: AreaContour[] } {
	const area = result?.assets.find((a) => a.assetId === assetId)
	const ok = area?.status === 'ok' ? area.areas.filter((a) => a.status === 'ok') : []
	const shown = onlyLargest ? ok.sort((a, b) => b.minutes - a.minutes).slice(0, 1) : ok
	return {
		lines: {
			type: 'FeatureCollection',
			features: shown.map((a) => ({
				type: 'Feature',
				properties: { minutes: a.minutes },
				geometry: { type: 'MultiLineString', coordinates: a.polygon.coordinates },
			})),
		},
		labels: shown.map((a) => ({
			minutes: a.minutes,
			label: topOf(a.polygon.coordinates[0] as Ring),
		})),
	}
}
