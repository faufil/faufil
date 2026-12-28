import type { CameraRef } from '@maplibre/maplibre-react-native'
import type { RefObject } from 'react'

// How long after the commit that dropped the follow framing the flight starts. Any
// later task is enough on iPhone (see below); the margin covers a mount that waits a frame,
// and stays well under what a person notices.
export const FLIGHT_AFTER_UNFOLLOW_MS = 50

// On iPhone, waiting for the commit was not enough: the Camera's `flyTo` is queued on
// the main thread at once, while the new architecture mounts a commit at the end of the JS
// task, and the effect calling this runs inside that task. The flight started first, then the
// Camera's new props (no `center`) moved it back to where it stood. Android keeps the two in
// order. Returns what cancels a flight not yet started, so a newer choice replaces it.
export function flyAfterUnfollow(
	cameraRef: RefObject<CameraRef | null>,
	target: { lat: number; lon: number },
	onFlown: () => void,
): () => void {
	const timer = setTimeout(() => {
		cameraRef.current?.flyTo({ center: [target.lon, target.lat], zoom: 15 })
		onFlown()
	}, FLIGHT_AFTER_UNFOLLOW_MS)
	return () => clearTimeout(timer)
}
