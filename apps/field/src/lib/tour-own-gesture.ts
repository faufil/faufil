// A change landing right after the crew's own gesture is that gesture coming
// back, not news. Shared (module-level) because the gesture may be made from the POI
// sheet while the « Tournée mise à jour » line lives in the Tournée panel.
const OWN_GESTURE_WINDOW_MS = 5_000

let lastOwnGestureAt = 0

export function markOwnTourGesture(now = Date.now()): void {
	lastOwnGestureAt = now
}

export function isOwnTourGestureEcho(now = Date.now()): boolean {
	return now - lastOwnGestureAt < OWN_GESTURE_WINDOW_MS
}
