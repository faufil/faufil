import { useSyncExternalStore } from 'react'

// The one switch between the phone and the desktop layout: below 768 px of
// width, the phone one. Asked as `(min-width: 768px)` and inverted, which is `(max-width: 767px)`:
// the jsdom stub (test-setup.ts) answers `true` to any query, so every existing test keeps the
// desktop layout. A change of width re-renders in place, nothing remounts. The public link uses it
// too.
export const DESKTOP_QUERY = '(min-width: 768px)'

function subscribe(onChange: () => void) {
	const mql = window.matchMedia(DESKTOP_QUERY)
	mql.addEventListener('change', onChange)
	return () => mql.removeEventListener('change', onChange)
}

const isCompact = () => !window.matchMedia(DESKTOP_QUERY).matches

export function useCompactLayout(): boolean {
	return useSyncExternalStore(subscribe, isCompact, () => false)
}
