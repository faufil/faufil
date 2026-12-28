import { Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { PoiRow } from './dialogs'
import { routeNumberBorder } from './routing/route-palette'
import type { RoutingPoiMark } from './routing/routing-poi-marks'

// Routage disc of a POI in a Tournée: Moyen colour, rank, danger badge, outline.
export function PoiRankBadge({
	poi,
	mark,
}: {
	poi: Pick<PoiRow, 'dangerous'>
	mark: RoutingPoiMark
}) {
	const { t } = useTranslation()
	return (
		<>
			<span
				data-testid="routing-rank"
				className={`relative flex size-6 items-center justify-center rounded-full ${routeNumberBorder(mark.repeated === true)} text-xs font-semibold text-white shadow`}
				style={{ background: mark.color }}
			>
				{mark.rank}
				{poi.dangerous && (
					<span
						role="img"
						aria-label={t('workspace.poi.dangerous')}
						data-testid="poi-marker-danger"
						className="pulse-ring bg-warning text-warning absolute -top-1.5 -right-1.5 flex size-3 items-center justify-center rounded-full border-[1.5px] border-white"
					>
						<span aria-hidden="true" className="text-[8px] leading-none font-bold text-white">
							!
						</span>
					</span>
				)}
			</span>
			{mark.enRoute && (
				<span
					data-testid="routing-en-route"
					className="pointer-events-none absolute top-0 left-full ml-1 flex items-center gap-1 rounded-full bg-background px-2 py-0.5 text-xs whitespace-nowrap shadow"
				>
					<Lock className="size-3" aria-hidden="true" />
					{t('workspace.routing.enRoute')}
				</span>
			)}
		</>
	)
}
