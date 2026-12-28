import { cn } from '@/lib/utils'

import { PlainMarker } from '../plain-marker'
import { INK_LABEL, NO_CLICK } from './measure-ink'
import type { PlacedPoint } from './measure-model'

// A free point is a dot; a snapped Moyen or POI gets a ring around its own marker.
export function PointMark({ placed }: { placed: PlacedPoint }) {
	const free = placed.point.kind === 'map'
	return (
		<PlainMarker longitude={placed.lon} latitude={placed.lat} style={NO_CLICK}>
			<span
				data-testid="map-measure-point"
				className={cn(
					'block rounded-full ring-2 ring-white',
					free ? `size-3 ${INK_LABEL}` : 'size-10 border-[3px] border-[#1a1512]',
				)}
			/>
		</PlainMarker>
	)
}
