import { MapPin } from 'lucide-react'

import { PlainMarker } from './plain-marker'
import type { LocateTarget } from './use-map-locate'

// Where a Message's place was, when nothing on the map stands there now (a point, a
// position, a POI moved or deleted since). It stays until the map is asked to show another.
export function LocatedPointMarker({ target }: { target: LocateTarget | null }) {
	if (target?.kind !== 'point' || !target.marker) return null
	return (
		<PlainMarker longitude={target.lon} latitude={target.lat} anchor="bottom">
			<MapPin
				data-testid="located-point-marker"
				className="size-8 fill-orange-600 text-white drop-shadow-md"
				strokeWidth={1.5}
				aria-hidden
			/>
		</PlainMarker>
	)
}
