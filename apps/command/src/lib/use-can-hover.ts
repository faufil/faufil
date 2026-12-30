import { useSyncExternalStore } from 'react'

// Whether the main pointer can hover. Without it (a touch screen), what a card shows on hover
// has to stay visible. Asked as `(hover: hover)`: the jsdom stub answers `true` to any query, so
// tests keep the pointer layout unless they override `window.matchMedia`.
const HOVER_QUERY = '(hover: hover)'

function subscribe(onChange: () => void) {
	const mql = window.matchMedia(HOVER_QUERY)
	mql.addEventListener('change', onChange)
	return () => mql.removeEventListener('change', onChange)
}

const canHover = () => window.matchMedia(HOVER_QUERY).matches

export function useCanHover(): boolean {
	return useSyncExternalStore(subscribe, canHover, () => true)
}
