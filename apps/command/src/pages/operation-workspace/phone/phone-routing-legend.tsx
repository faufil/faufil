import { Route } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { RoutingLegend } from '../routing/routing-map-layer'
import type { WorkspaceLayout } from './phone-layout'

// Above the panel, by the same gap as the map's other buttons (`phone-map-controls.tsx`).
const GAP_PX = 12

/** The Routage legend: on the map on the desktop, behind a button on a phone. */
export function RoutingLegendFor({ layout, inset }: { layout: WorkspaceLayout; inset: number }) {
	return layout === 'phone' ? <PhoneRoutingLegend bottomInset={inset} /> : <RoutingLegend />
}

// A phone has no room for the legend under the panel: a round button on the
// left of the map, above the panel, opens it.
function PhoneRoutingLegend({ bottomInset }: { bottomInset: number }) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	return (
		<div
			data-testid="phone-routing-legend"
			className="absolute left-3 z-10 flex flex-col items-start gap-2 [&>div]:pointer-events-auto [&>div]:static"
			style={{ bottom: bottomInset + GAP_PX }}
		>
			{open && <RoutingLegend />}
			<button
				type="button"
				aria-expanded={open}
				aria-label={t('workspace.routing.phone.legend')}
				className="flex size-12 items-center justify-center rounded-2xl bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 active:bg-accent aria-expanded:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
				onClick={() => setOpen(!open)}
			>
				<Route className="size-5" aria-hidden="true" />
			</button>
		</div>
	)
}
