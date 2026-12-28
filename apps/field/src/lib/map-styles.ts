import type { StyleSpecification } from '@maplibre/maplibre-react-native'
import { ignPlanStyleUrl } from './ign-plan-style'
import { HOT_STYLE, IGN_ORTHO_STYLE, SATELLITE_STYLE, TOPO_STYLE } from './map-styles-raster'

// A curated, self-hostable list rather than a free-form URL field
// (off-grid/self-hosted constraint, §1/§6). Mirrors App PC's own catalog
// (apps/command/src/lib/map-styles.ts) — "streets" keeps the exact URL
// config.ts's MAP_STYLE_URL already defaulted to; every other entry is a free,
// no-API-key source (OpenFreeMap vector styles, Esri/OpenTopoMap/IGN/HOT raster
// tiles, the IGN vector plan) — self-hosting any of them later is a separate infra task, same
// acceptable-for-now precedent as the streets URL itself.
export type MapStyleId =
	| 'streets'
	| 'positron'
	| 'dark'
	| 'satellite'
	| 'topo'
	| 'ign-plan'
	| 'ign-ortho'
	| 'hot'

// Kept exported and imported by lib/server-profile.ts (rather
// than inlined here) so every ServerProfile carries its own `mapStyleUrl`, defaulting
// to this same public URL: parity with App PC's `VITE_MAP_STYLE_URL` build-time
// override, adapted to App Terrain's runtime profile-picker (no build-time env exists
// per device). Local/Production stay on this public URL — only the off-grid profile
// derives its own from the box's own tileserver instead
// (`buildOffgridProfile` in server-profile.ts), since it's the only one that can't
// reach the public internet on site.
export const DEFAULT_STREETS_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'

// Same OpenFreeMap host, schema, glyphs and sprite as "streets", just a
// different style URL: no self-hosting/offline concern beyond what "streets" already
// carries, so these stay plain URLs rather than StyleSpecification objects.
const POSITRON_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
const DARK_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark'

// "streets" takes the active ServerProfile's own `mapStyleUrl`, and « Plan IGN »
// its `apiUrl` (MapScreen resolves both via useServerProfile), so switching profile
// changes them without touching this file.
export interface MapStyleSources {
	streetsStyleUrl: string
	apiUrl: string
}

export function buildMapStyles({
	streetsStyleUrl,
	apiUrl,
}: MapStyleSources): Record<MapStyleId, string | StyleSpecification> {
	return {
		streets: streetsStyleUrl,
		positron: POSITRON_STYLE_URL,
		dark: DARK_STYLE_URL,
		satellite: SATELLITE_STYLE,
		topo: TOPO_STYLE,
		'ign-plan': ignPlanStyleUrl(apiUrl),
		'ign-ortho': IGN_ORTHO_STYLE,
		hot: HOT_STYLE,
	}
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
