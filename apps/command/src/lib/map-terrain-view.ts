import type { Map as MaplibreMap } from 'maplibre-gl'

import { TERRAIN_PITCH, TERRAIN_SOURCE_ID } from './map-terrain'

// The 3D view's camera: one state, the wait for the relief, the rotation by steps.

// In 2D the map is flat and no gesture tilts it; in 3D it stays tilted and no gesture lays
// it flat. `free` lets the camera move between the two. Each setter checks the other bound,
// hence the order of the calls.
export const MIN_3D_PITCH = 30
export type PitchLock = '2d' | '3d' | 'free'
export const viewLock = (shown3d: boolean): PitchLock => (shown3d ? '3d' : '2d')

export function lockPitch(map: Pick<MaplibreMap, 'setMinPitch' | 'setMaxPitch'>, lock: PitchLock) {
	if (lock === '3d') {
		map.setMaxPitch(TERRAIN_PITCH)
		map.setMinPitch(MIN_3D_PITCH)
		return
	}
	map.setMinPitch(0)
	map.setMaxPitch(lock === '2d' ? 0 : TERRAIN_PITCH)
}

// The map tilts only once the relief is ready for the view, so no cliff appears tile by tile.
export const TERRAIN_READY_TIMEOUT_MS = 5000

type ReadyMap = Pick<MaplibreMap, 'on' | 'off' | 'getSource' | 'isSourceLoaded'>
interface SourceEvent {
	sourceId?: string
	tile?: unknown
}

// Calls `onReady` once the relief tiles of the view have arrived, `onFail` if none could be
// read (server unreachable) or if they are not all there after the timeout. Returns a stop.
export function watchTerrainReady(
	map: ReadyMap,
	{ onReady, onFail }: { onReady: () => void; onFail: () => void },
	timeoutMs = TERRAIN_READY_TIMEOUT_MS,
): () => void {
	let tiles = 0
	let errors = 0
	const handleData = (event: SourceEvent) => {
		if (event.sourceId === TERRAIN_SOURCE_ID && event.tile) tiles += 1
	}
	const handleError = (event: SourceEvent) => {
		if (event.sourceId === TERRAIN_SOURCE_ID) errors += 1
	}
	const stop = () => {
		clearTimeout(timer)
		map.off('sourcedata', handleData)
		map.off('error', handleError)
		map.off('idle', check)
	}
	const finish = (ready: boolean) => {
		stop()
		if (ready) onReady()
		else onFail()
	}
	function check() {
		if (!map.getSource(TERRAIN_SOURCE_ID) || !map.isSourceLoaded(TERRAIN_SOURCE_ID)) return
		finish(tiles > 0 || errors === 0)
	}
	const timer = setTimeout(() => finish(false), timeoutMs)
	map.on('sourcedata', handleData)
	map.on('error', handleError)
	map.on('idle', check)
	return stop
}

// « Tourner à gauche » and « à droite », by steps of 45° from north. As in the mockup,
// turning to the left lowers the bearing.
export const ROTATION_STEP = 45
export type RotationDirection = 'left' | 'right'
export function nextBearing(bearing: number, direction: RotationDirection): number {
	const steps = bearing / ROTATION_STEP
	// A bearing a hair off a step (an animation cut short) counts as on it.
	const rounded = Math.abs(steps - Math.round(steps)) < 0.01 ? Math.round(steps) : steps
	const next =
		direction === 'right'
			? (Math.floor(rounded) + 1) * ROTATION_STEP
			: (Math.ceil(rounded) - 1) * ROTATION_STEP
	return ((((next + 180) % 360) + 360) % 360) - 180
}

// Framing on a Moyen, a Zone or the Operation keeps the orientation of the view: MapLibre's
// fitBounds turns the map back to north unless given a bearing. Returns the undo.
export function keepBearingWhenFraming(map: Pick<MaplibreMap, 'cameraForBounds' | 'getBearing'>) {
	const original = map.cameraForBounds
	map.cameraForBounds = (bounds, options) =>
		original.call(map, bounds, { bearing: map.getBearing(), ...options })
	return () => {
		map.cameraForBounds = original
	}
}
