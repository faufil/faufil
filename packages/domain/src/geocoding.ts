// Geographic search. A `GeocodingProvider` mirrors `RoutingProvider` (routing.ts):
// a self-hosted engine behind a narrow interface that **never throws** for a business-level
// outcome — any failure (unreachable, misconfigured, unreadable body) collapses to
// `unavailable`, so the swap point for a different geocoder (Nominatim/Pelias/hosted) is one
// env variable, never a rewrite at a call site.
import { z } from 'zod'

import { MAX_SHORT_TEXT_LENGTH } from './text-bounds'

export const geocodeResultItemSchema = z.object({
	// The primary display name (e.g. "Tour Eiffel", "12 Rue de Rivoli").
	label: z.string().min(1),
	lat: z.number(),
	lon: z.number(),
	// The place kind (Photon's `osm_value`, e.g. "city", "peak"), null when absent.
	type: z.string().nullable(),
	// A disambiguating context line (e.g. "Paris, Île-de-France, France"), null when absent.
	context: z.string().nullable(),
})
export type GeocodeResultItem = z.infer<typeof geocodeResultItemSchema>

// Same 2-valued, never-throwing discipline as RouteResult's `unavailable`.
export type GeocodeResult =
	| { status: 'ok'; results: GeocodeResultItem[] }
	| { status: 'unavailable' }

export interface GeocodeQuery {
	query: string
	limit?: number
	// Bias results toward this point (viewport/perimeter centre).
	focus?: { lat: number; lon: number }
}

// The reverse direction: coordinates → a readable address. Same
// 2-valued, never-throwing discipline as `GeocodeResult` — an `unavailable` covers
// both "geocoder unreachable" and "no address at these coordinates" (a col, a
// clearing, a point at sea): the caller (`poi-geocoding.ts`) never distinguishes
// the two, so the provider doesn't either.
export type ReverseGeocodeResult = { status: 'ok'; address: string } | { status: 'unavailable' }

export interface ReverseGeocodeQuery {
	lat: number
	lon: number
}

export interface GeocodingProvider {
	search(query: GeocodeQuery): Promise<GeocodeResult>
	reverse(query: ReverseGeocodeQuery): Promise<ReverseGeocodeResult>
}

// tRPC `geocode.search` input — op-scoped like the other map queries.
// `.max()` keeps an unbounded query from being forwarded as-is to the self-hosted
// geocoder; no legitimate place name or address needs more than this.
export const geocodeSearchInputSchema = z.object({
	query: z.string().min(2).max(MAX_SHORT_TEXT_LENGTH),
	focus: z.object({ lat: z.number(), lon: z.number() }).optional(),
	operationId: z.string().uuid(),
})
export type GeocodeSearchInput = z.infer<typeof geocodeSearchInputSchema>
