import { type RefObject, useEffect, useRef, useState } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import { TERRAIN_PITCH } from '@/lib/map-terrain'
import {
	keepBearingWhenFraming,
	lockPitch,
	viewLock,
	watchTerrainReady,
} from '@/lib/map-terrain-view'

export type LoadedMap = NonNullable<ReturnType<MapRef['getMap']>>

// Eases the pitch, then locks it to what is shown once the camera stops. The listener goes
// first: with reduced motion the ease is instant and `moveend` fires inside `easeTo`.
function easePitch(instance: LoadedMap, pitch: number, shownRef: RefObject<boolean>) {
	instance.once('moveend', () => lockPitch(instance, viewLock(shownRef.current)))
	instance.easeTo({ pitch })
}

// Tilts the map into 3D and lays it flat again. While a tool that records a place is open
// (`enabled` but not `shown3d`), flat at once, and the 3D view's pitch comes back after.
export function useTerrainCamera(
	map: () => LoadedMap | undefined,
	enabled: boolean,
	shown3d: boolean,
) {
	const shownRef = useRef(false)
	const resumePitchRef = useRef<number | null>(null)
	useEffect(() => {
		const instance = map()
		if (!instance) return
		if (!enabled) resumePitchRef.current = null
		if (shownRef.current === shown3d) {
			lockPitch(instance, viewLock(shown3d)) // at mount: a 2D map can't be tilted
			return
		}
		shownRef.current = shown3d
		lockPitch(instance, 'free')
		if (shown3d) {
			const pitch = resumePitchRef.current ?? TERRAIN_PITCH
			resumePitchRef.current = null
			easePitch(instance, pitch, shownRef)
		} else if (enabled) {
			resumePitchRef.current = instance.getPitch()
			instance.jumpTo({ pitch: 0 }) // before any click can land
			lockPitch(instance, '2d')
		} else {
			easePitch(instance, 0, shownRef)
		}
	}, [map, enabled, shown3d])
	useEffect(() => {
		const instance = map()
		return instance ? keepBearingWhenFraming(instance) : undefined
	}, [map])
}

// Asked for, the 3D view waits for the relief of the view before tilting. Ready stays true
// until the view is left; a tool open meanwhile pauses the wait.
export function useTerrainReady(
	map: () => LoadedMap | undefined,
	enabled: boolean,
	flat: boolean,
	onFail: () => void,
) {
	const [ready, setReady] = useState(false)
	if (!enabled && ready) setReady(false)
	const waiting = enabled && !ready && !flat
	useEffect(() => {
		const instance = map()
		if (!instance || !waiting) return
		return watchTerrainReady(instance, { onReady: () => setReady(true), onFail })
	}, [map, waiting, onFail])
	return enabled && ready
}
