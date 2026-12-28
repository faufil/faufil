import { type OperationPerimeter, perimeterSizeKm, roundKm } from '@faufil/domain'

import type { OfflineMapCardState } from './offline-map-card'
import type { OfflinePackMetadata } from './offline-map-pack'
import { isUpdatable, packBounds } from './offline-pack-change'
import { type Bounds, distanceToBoundsMeters, uncoveredParts } from './offline-zone-geometry'

// What « Voir la zone » draws for each state of the « Carte hors ligne »
// line (maquette 2615, 01 to 04): with a Pack, its own bounds; without, the Périmètre.

export type OfflineZoneTag =
	| { kind: 'to-download' }
	| { kind: 'percent'; percent: number }
	| { kind: 'downloaded' }

export interface OfflineZoneView {
	// The green frame.
	bounds: Bounds
	// The part of the Périmètre the Pack misses, hatched.
	missing: Bounds[]
	perimeter: Bounds | null
	tag: OfflineZoneTag
	// What the sheet measures: the Périmètre an update would download, else the frame.
	measured: Bounds
	// « Vous êtes dans la zone couverte » is meaningless once the zone has changed.
	showDistance: boolean
}

function tagOf(state: OfflineMapCardState): OfflineZoneTag {
	switch (state.kind) {
		case 'ready':
		case 'perimeter-changed':
			return { kind: 'downloaded' }
		case 'downloading':
			return { kind: 'percent', percent: state.percent }
		case 'interrupted':
			return state.percent === null
				? { kind: 'to-download' }
				: { kind: 'percent', percent: state.percent }
		default:
			return { kind: 'to-download' }
	}
}

const ZONED_STATES: ReadonlySet<OfflineMapCardState['kind']> = new Set([
	'to-download',
	'downloading',
	'ready',
	'perimeter-changed',
	'interrupted',
	'too-large',
])

/** The zone to draw, or null when the line offers no « Voir la zone ». */
export function offlineZoneView(
	state: OfflineMapCardState,
	pack: OfflinePackMetadata | null,
	perimeter: OperationPerimeter | null,
): OfflineZoneView | null {
	if (!ZONED_STATES.has(state.kind)) return null
	const bounds = pack ? packBounds(pack) : perimeter
	if (!bounds) return null
	const changed = state.kind === 'perimeter-changed'
	const update = changed && isUpdatable(state.change) ? perimeter : null
	return {
		bounds,
		// Only a grown Périmètre has a part outside the Pack; a shrunk one leaves none.
		missing: update ? uncoveredParts(update, bounds) : [],
		perimeter,
		tag: tagOf(state),
		measured: update ?? bounds,
		showDistance: !changed,
	}
}

function formatKm(km: number, language: string): string {
	return new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(km)
}

/** « 13 × 12 km », one decimal under 10 km, as the App Coordination shows it. */
export function zoneSizeLabel(bounds: Bounds, language: string): string {
	const { width, height } = perimeterSizeKm(bounds)
	return `${formatKm(width, language)} × ${formatKm(height, language)} km`
}

/** Kilometres to the zone, or null when the person is inside it. */
export function distanceToZoneLabel(
	point: { lat: number; lon: number },
	bounds: Bounds,
	language: string,
): string | null {
	const meters = distanceToBoundsMeters(point, bounds)
	return meters === 0 ? null : `${formatKm(roundKm(meters), language)} km`
}
