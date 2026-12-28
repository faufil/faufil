// Search against a self-hosted Photon, shaped like `OrsRoutingProvider`: never
// throws, any failure (unreachable, too slow, unparseable body) is `unavailable`. The
// GeoJSON→results mapping is a pure exported function, testable without a live Photon.
import { serverConfig } from '@faufil/domain'
import type {
	GeocodeQuery,
	GeocodeResult,
	GeocodeResultItem,
	GeocodingProvider,
	ReverseGeocodeQuery,
	ReverseGeocodeResult,
} from '@faufil/domain'

import { type FetchLike, REQUEST_TIMEOUT_MS, defaultFetch, timedFetch } from './outbound-fetch'

const DEFAULT_LIMIT = 8

export class PhotonGeocodingProvider implements GeocodingProvider {
	constructor(
		private readonly baseUrl: string,
		private readonly fetchImpl: FetchLike = defaultFetch,
		readonly timeoutMs: number = REQUEST_TIMEOUT_MS,
	) {}

	async search(query: GeocodeQuery): Promise<GeocodeResult> {
		const params = new URLSearchParams({
			q: query.query,
			limit: String(query.limit ?? DEFAULT_LIMIT),
		})
		// Focus bias: Photon ranks results near this point higher.
		if (query.focus) {
			params.set('lat', String(query.focus.lat))
			params.set('lon', String(query.focus.lon))
		}

		let response: Response
		try {
			const url = `${this.baseUrl}/api?${params.toString()}`
			response = await timedFetch(this.fetchImpl, url, this.timeoutMs)
		} catch {
			return { status: 'unavailable' }
		}
		if (!response.ok) return { status: 'unavailable' }

		const body = await response.json().catch(() => null)
		const results = parsePhotonFeatures(body)
		if (results === null) return { status: 'unavailable' }
		return { status: 'ok', results }
	}

	// Photon's `/reverse?lat=&lon=`, same never-throw shape as `search`.
	async reverse(query: ReverseGeocodeQuery): Promise<ReverseGeocodeResult> {
		const params = new URLSearchParams({ lat: String(query.lat), lon: String(query.lon) })

		let response: Response
		try {
			const url = `${this.baseUrl}/reverse?${params.toString()}`
			response = await timedFetch(this.fetchImpl, url, this.timeoutMs)
		} catch {
			return { status: 'unavailable' }
		}
		if (!response.ok) return { status: 'unavailable' }

		const body = await response.json().catch(() => null)
		const address = parsePhotonReverseFeature(body)
		if (address === null) return { status: 'unavailable' }
		return { status: 'ok', address }
	}
}

// Map a Photon GeoJSON FeatureCollection → result items. Returns null (→ `unavailable`) when
// the body isn't a recognizable FeatureCollection; a single malformed feature is dropped, not
// fatal (same per-item tolerance `parseOrsSteps` applies).
export function parsePhotonFeatures(body: unknown): GeocodeResultItem[] | null {
	if (typeof body !== 'object' || body === null) return null
	const features = (body as { features?: unknown }).features
	if (!Array.isArray(features)) return null
	const results: GeocodeResultItem[] = []
	for (const feature of features) {
		const item = photonFeatureToResult(feature)
		if (item) results.push(item)
	}
	return results
}

function photonFeatureToResult(feature: unknown): GeocodeResultItem | null {
	if (typeof feature !== 'object' || feature === null) return null
	const { geometry, properties } = feature as {
		geometry?: { coordinates?: unknown }
		properties?: Record<string, unknown>
	}
	const coordinates = geometry?.coordinates
	if (
		!Array.isArray(coordinates) ||
		typeof coordinates[0] !== 'number' ||
		typeof coordinates[1] !== 'number'
	) {
		return null
	}
	const props = properties ?? {}
	// A named feature is required — an unnamed hit has nothing to show in the list.
	const label = buildLabel(props)
	if (!label) return null
	// Photon GeoJSON is [lon, lat].
	return {
		label,
		lat: coordinates[1],
		lon: coordinates[0],
		type: stringProp(props.osm_value) ?? stringProp(props.osm_key),
		context: buildContext(props),
	}
}

// Prefer a street address ("12 Rue de Rivoli") when Photon carries house number + street,
// else the feature name.
function buildLabel(props: Record<string, unknown>): string | null {
	const name = stringProp(props.name)
	const street = stringProp(props.street)
	const houseNumber = stringProp(props.housenumber)
	if (street && houseNumber) return `${houseNumber} ${street}`
	return name ?? street ?? null
}

function buildContext(props: Record<string, unknown>): string | null {
	const parts = [stringProp(props.city), stringProp(props.state), stringProp(props.country)].filter(
		(part): part is string => part !== null,
	)
	return parts.length > 0 ? parts.join(', ') : null
}

function stringProp(value: unknown): string | null {
	return typeof value === 'string' && value.length > 0 ? value : null
}

// Photon's `/reverse` returns a FeatureCollection like `/api` does, in
// practice with at most one feature; the first (and only) one is the answer. Reuses
// `buildLabel`/`buildContext`, the same composition `search` already uses, per the
// ADR's explicit instruction not to invent a second address-building logic.
export function parsePhotonReverseFeature(body: unknown): string | null {
	if (typeof body !== 'object' || body === null) return null
	const features = (body as { features?: unknown }).features
	if (!Array.isArray(features) || features.length === 0) return null
	const first = features[0]
	if (typeof first !== 'object' || first === null) return null
	const { properties } = first as { properties?: Record<string, unknown> }
	return buildAddress(properties ?? {})
}

function buildAddress(props: Record<string, unknown>): string | null {
	const label = buildLabel(props)
	const context = buildContext(props)
	if (label && context) return `${label}, ${context}`
	return label ?? context
}

// No geocoder configured: the resolved implementation, not an `if` at each call site.
export const unavailableGeocodingProvider: GeocodingProvider = {
	async search(): Promise<GeocodeResult> {
		return { status: 'unavailable' }
	},
	async reverse(): Promise<ReverseGeocodeResult> {
		return { status: 'unavailable' }
	},
}

// Resolved once at module load, like `routingProvider`. `GEOCODER_KIND` (default `photon`)
// is the swap point; without `GEOCODER_BASE_URL`, search is `unavailable`.
const geocoderConfig = serverConfig().geocoder
export const geocodingProvider: GeocodingProvider =
	geocoderConfig.kind === 'photon' && geocoderConfig.baseUrl
		? new PhotonGeocodingProvider(geocoderConfig.baseUrl)
		: unavailableGeocodingProvider
