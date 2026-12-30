import {
	type CoordinateFormat,
	type MessageLocation,
	type MessageLocationInput,
	haversineDistanceMeters,
	parseCoordinates,
} from '@faufil/domain'

// What « Joindre un lieu » offers for a search: pasted coordinates
// read in any of the six formats, otherwise the POIs then the Moyens whose name matches.
// Pure, no React.

export interface PlacePoi {
	id: string
	name: string
	icon: string | null
	lat: number | null
	lon: number | null
}

export interface PlaceAsset {
	id: string
	name: string
	icon: string | null
	paused: boolean
	// The position the map holds now, `null` without one. `at` is the reading time, ISO.
	position: { lat: number; lon: number; at: string } | null
}

// Why a Moyen is listed greyed and cannot be joined: Pause hides its position.
export type PlaceUnavailable = 'paused' | 'noPosition'

export interface PlaceOption {
	key: string
	location: MessageLocation
	distanceMeters: number | null
	unavailable: PlaceUnavailable | null
}

export type PlaceOptions =
	| { kind: 'coordinates'; readings: Array<{ format: CoordinateFormat; option: PlaceOption }> }
	| { kind: 'list'; pois: PlaceOption[]; assets: PlaceOption[] }

type Point = { lat: number; lon: number }

function fold(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export function pointLocation({ lat, lon }: Point): MessageLocation {
	return { kind: 'point', id: null, name: null, icon: null, lat, lon, positionAt: null }
}

function poiOption(poi: PlacePoi & Point, origin: Point | null): PlaceOption {
	const { id, name, icon, lat, lon } = poi
	return {
		key: `poi-${id}`,
		location: { kind: 'poi', id, name, icon, lat, lon, positionAt: null },
		distanceMeters: origin ? haversineDistanceMeters(origin, poi) : null,
		unavailable: null,
	}
}

function assetOption(asset: PlaceAsset, origin: Point | null): PlaceOption {
	const { id, name, icon, position } = asset
	const unavailable = asset.paused ? 'paused' : position ? null : 'noPosition'
	const shown = unavailable ? null : position
	return {
		key: `asset-${id}`,
		location: {
			...{ kind: 'asset', id, name, icon },
			...{ lat: shown?.lat ?? null, lon: shown?.lon ?? null, positionAt: shown?.at ?? null },
		},
		distanceMeters: origin && shown ? haversineDistanceMeters(origin, shown) : null,
		unavailable,
	}
}

// Joinable first, then nearest (a missing distance last), then by name.
function compare(locale: string) {
	return (a: PlaceOption, b: PlaceOption) => {
		if (!a.unavailable !== !b.unavailable) return a.unavailable ? 1 : -1
		const da = a.distanceMeters ?? Number.POSITIVE_INFINITY
		const db = b.distanceMeters ?? Number.POSITIVE_INFINITY
		if (da !== db) return da - db
		return (a.location.name ?? '').localeCompare(b.location.name ?? '', locale)
	}
}

// `origin` is the open fil's Moyen position, `null` elsewhere: then no distance, and the
// lists are alphabetical. That Moyen itself is not offered.
export function placeOptions(input: {
	query: string
	pois: readonly PlacePoi[]
	assets: readonly PlaceAsset[]
	origin: { assetId: string; point: Point | null } | null
	locale: string
}): PlaceOptions {
	const parsed = parseCoordinates(input.query)
	if (parsed.ok) {
		const readings = parsed.readings.map(({ format, lat, lon }) => ({
			format,
			option: {
				key: `point-${format}`,
				location: pointLocation({ lat, lon }),
				distanceMeters: null,
				unavailable: null,
			},
		}))
		return { kind: 'coordinates', readings }
	}
	const needle = fold(input.query.trim())
	const matches = (name: string) => fold(name).includes(needle)
	const from = input.origin?.point ?? null
	const located = (poi: PlacePoi): poi is PlacePoi & Point => poi.lat !== null && poi.lon !== null
	const pois = input.pois.filter((poi) => located(poi) && matches(poi.name)) as Array<
		PlacePoi & Point
	>
	const assets = input.assets.filter(
		(asset) => asset.id !== input.origin?.assetId && matches(asset.name),
	)
	const order = compare(input.locale)
	return {
		kind: 'list',
		pois: pois.map((poi) => poiOption(poi, from)).sort(order),
		assets: assets.map((asset) => assetOption(asset, from)).sort(order),
	}
}

// The joinable rows in the order ↑ and ↓ walk them.
export function selectableOptions(options: PlaceOptions): PlaceOption[] {
	if (options.kind === 'coordinates') return options.readings.map((reading) => reading.option)
	return [...options.pois, ...options.assets].filter((option) => !option.unavailable)
}

// What the server is sent: the place as chosen, frozen now.
export function toLocationInput(
	location: MessageLocation | null | undefined,
): MessageLocationInput | undefined {
	if (!location) return undefined
	const { kind, id, name, icon, lat, lon, positionAt } = location
	if (lat === null || lon === null) return undefined
	if (kind === 'point') return { kind, lat, lon }
	if (!id || !name) return undefined
	if (kind === 'poi') return { kind, id, name, icon: icon ?? undefined, lat, lon }
	if (kind === 'asset' && positionAt) {
		return { kind, id, name, icon: icon ?? undefined, lat, lon, positionAt }
	}
	return undefined
}
