import type { LabelPlacement } from '@/lib/asset-label-layout'

// The POI's name, taken out of the flow (`absolute`) like the Moyen's: the marker's box stays
// the badge and the marker stays anchored on its real position.
export function PoiMarkerLabel({ name, placement }: { name: string; placement: LabelPlacement }) {
	return (
		<span
			data-testid="poi-marker-label"
			className="pointer-events-none absolute whitespace-nowrap rounded bg-background px-1 text-xs shadow"
			style={{
				left: '50%',
				top: '50%',
				transform: `translate(calc(-50% + ${placement.dx}px), calc(-50% + ${placement.dy}px))`,
			}}
		>
			{name}
		</span>
	)
}
