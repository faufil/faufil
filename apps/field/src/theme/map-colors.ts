import { toHexPalette } from '@faufil/design-tokens'

import type { MapStyleId } from '../lib/map-styles'
import { themeColors } from './tokens'

// What MapLibre draws on the basemap reads against the basemap, not against the
// app's surfaces: a user in dark theme can keep « Sobre », a user in light can pick
// « Nuit ». So these colors do not follow the theme. Markers, clusters, the route and
// the self marker keep the colors they always had; status, POI Type and Zone colors come
// from the server and are not touched either.

const light = themeColors.light
const dark = themeColors.dark
const steps = toHexPalette()

export const mapColors = {
	// The white of the map symbols: disc behind a marker icon, ring and count of a cluster
	// bubble, glyph on a filled circle.
	symbolWhite: light.card,
	// The two tones for a glyph or text on a POI Type or Status color (lib/contrast-color.ts);
	// the dark one also fills the searched place's disc.
	darkInk: light.foreground,
	lightInk: light.primaryForeground,
	unsyncedFailed: steps.red[500],
	// Stand-ins for a POI Type or Zone Type color the server did not send.
	untypedPoi: light.mutedForeground,
	untypedZone: steps.red[500],
	dispatch: steps.amber[500],
	danger: steps.red[700], // The warning triangle of a dangerous POI
	cluster: steps.primary[500],
	self: steps.primary[500],
	comet: steps.blue[500],
	arrivalZone: steps.primary[500],
	routeCasing: steps.blue[600],
	route: steps.blue[400],
} as const

export interface MapLabelInk {
	text: string
	halo: string
}

// Basemaps drawn mostly dark: the night style and the two aerial photos.
export const DARK_BASEMAPS: ReadonlySet<MapStyleId> = new Set(['dark', 'satellite', 'ign-ortho'])

const ON_LIGHT_BASEMAP: MapLabelInk = { text: light.foreground, halo: light.card }
const ON_DARK_BASEMAP: MapLabelInk = { text: dark.foreground, halo: dark.background }

/** Text and halo of a name drawn on the map (Moyen, POI, Zone), for the basemap shown. */
export function mapLabelInk(styleId: MapStyleId): MapLabelInk {
	return DARK_BASEMAPS.has(styleId) ? ON_DARK_BASEMAP : ON_LIGHT_BASEMAP
}
