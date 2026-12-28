import type { ReactNode } from 'react'

// The map of « Nouveau routage » in jsdom: no WebGL, so its parts render their children and
// `useMap` has no map (names stay above their Moyen). The bounds it was framed on are kept
// on the element for the tests that check them.
export default function MapLibreMap({
	children,
	initialViewState,
}: {
	children: ReactNode
	initialViewState?: { bounds: unknown }
}) {
	return (
		<div data-testid="map" data-bounds={JSON.stringify(initialViewState?.bounds ?? null)}>
			{children}
		</div>
	)
}
// `LocalizedMap` renders the named export.
export { MapLibreMap as Map }
export const Layer = () => null
export const Source = ({ children }: { children: ReactNode }) => <>{children}</>
export const Marker = ({ children }: { children: ReactNode }) => <>{children}</>
export const NavigationControl = () => null
export const useMap = () => ({ current: undefined })
