import { Plus } from 'lucide-react'
import { useState } from 'react'

// Adding a point on a phone: a pin marks the middle of the map still visible
// above the panel, and the map moves under it. The point lands at the camera's center, which the
// map's bottom padding already keeps in that middle (use-map-bottom-inset.ts).
export function usePoiPlacement() {
	const [placing, setPlacing] = useState(false)
	return { placing, setPlacing }
}

/** Over the map, its tip on the visible middle. `bottomInset`: the px the panel covers. */
export function PhonePoiPin({ bottomInset }: { bottomInset: number }) {
	return (
		<div
			data-testid="phone-poi-pin"
			aria-hidden
			className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 -translate-y-[calc(100%+9px)]"
			style={{ top: `calc((100% - ${bottomInset}px) / 2)` }}
		>
			<span className="flex size-11 -rotate-45 items-center justify-center rounded-[50%_50%_50%_0] border-2 border-white bg-primary shadow-lg">
				<Plus className="size-6 rotate-45 text-primary-foreground" strokeWidth={3} />
			</span>
		</div>
	)
}
