import type { MapFraming } from '@faufil/domain'
import type { CameraStop } from '@maplibre/maplibre-react-native'

import type { LocationReading } from './location/types'

// Navigation mode frames tighter than the map's own default 15 (the
// zoom every other camera stop below uses): the field user is following a
// route on foot/in a vehicle and wants the road ahead, not the
// operation-wide overview. First-pass default, tunable after real-world
// testing — same precedent as the heading speed/smoothing constants.
export const NAVIGATION_ZOOM = 17

// MapScreen's own single source of truth for the Camera's
// declarative center/zoom/bounds, extracted as a pure function (was
// `resolveFramingStop`, inline in MapScreen.tsx) so the priority chain is
// unit-tested directly rather than only through MapScreen's own integration
// suite. The original priority order is preserved exactly: a located POI wins
// over a located Moyen, which wins over the device's own live position
// (tighter-zoomed while navigating), which wins over the Opération-wide
// framing fallback.
export function resolveCameraFramingStop(input: {
	locatedPoi: { lat: number; lon: number } | null
	locatedMoyen: { lat: number; lon: number } | undefined
	lastReading: LocationReading | null
	navigationMode: boolean
	operationFraming: MapFraming
}): Partial<CameraStop> {
	const { locatedPoi, locatedMoyen, lastReading, navigationMode, operationFraming } = input
	if (locatedPoi) return { center: [locatedPoi.lon, locatedPoi.lat], zoom: 15 }
	if (locatedMoyen) return { center: [locatedMoyen.lon, locatedMoyen.lat], zoom: 15 }
	// While navigating, follow the user's own position at the tighter
	// NAVIGATION_ZOOM; a located target (above) still wins, since that's a
	// deliberate "jump there" the user just asked for.
	if (lastReading)
		return {
			center: [lastReading.lon, lastReading.lat],
			zoom: navigationMode ? NAVIGATION_ZOOM : 15,
		}
	if (operationFraming.kind === 'bounds') {
		return {
			bounds: [
				operationFraming.sw.lon,
				operationFraming.sw.lat,
				operationFraming.ne.lon,
				operationFraming.ne.lat,
			],
		}
	}
	if (operationFraming.kind === 'point') {
		return { center: [operationFraming.center.lon, operationFraming.center.lat], zoom: 15 }
	}
	return {}
}
