import type { StyleSpecification } from 'maplibre-gl'
import { HOT_STYLE, IGN_ORTHO_STYLE, SATELLITE_STYLE, TOPO_STYLE } from './map-styles-raster'
import { API_URL, MAP_STYLE_URL } from './runtime-config'

// A curated, self-hostable list rather than a free-form URL field
// (off-grid/self-hosted constraint, §1/§6). "streets" keeps the exact URL
// operation-map.tsx already defaulted to; every other entry is a free, no-API-key
// source (OpenFreeMap vector styles, Esri/OpenTopoMap/IGN/HOT raster tiles) —
// self-hosting any of them later is a separate infra task, same acceptable-for-now
// precedent the streets URL's own original comment already set.
export type MapStyleId =
	| 'streets'
	| 'positron'
	| 'dark'
	| 'satellite'
	| 'topo'
	| 'ign-plan'
	| 'ign-ortho'
	| 'hot'

const STREETS_STYLE_URL = MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/liberty'

// Same OpenFreeMap host, schema, glyphs and sprite as "streets", just a
// different style URL: no self-hosting/offline concern beyond what "streets" already
// carries, so these stay plain URLs rather than StyleSpecification objects.
const POSITRON_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
const DARK_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark'

// « Plan IGN » is the IGN vector plan (contour lines, trails), served as our own
// copy by the API (`apps/api/src/map-styles`) so its labels use OpenFreeMap's "Noto Sans"
// glyphs. Same id as the raster entry it replaces: a workstation that chose it keeps it.
const IGN_PLAN_STYLE_URL = `${API_URL}/map-styles/ign-plan.json`

export const MAP_STYLES: Record<MapStyleId, string | StyleSpecification> = {
	streets: STREETS_STYLE_URL,
	positron: POSITRON_STYLE_URL,
	dark: DARK_STYLE_URL,
	satellite: SATELLITE_STYLE,
	topo: TOPO_STYLE,
	'ign-plan': IGN_PLAN_STYLE_URL,
	'ign-ortho': IGN_ORTHO_STYLE,
	hot: HOT_STYLE,
}

export function isMapStyleId(value: string | null): value is MapStyleId {
	return (
		value === 'streets' ||
		value === 'positron' ||
		value === 'dark' ||
		value === 'satellite' ||
		value === 'topo' ||
		value === 'ign-plan' ||
		value === 'ign-ortho' ||
		value === 'hot'
	)
}
