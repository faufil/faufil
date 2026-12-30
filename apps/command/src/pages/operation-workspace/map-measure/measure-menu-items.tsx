import { Ruler, Timer, Waypoints } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { MapContextMenuItem } from '../map-context-menu'
import { usePhoneMap } from '../phone/use-phone-map'
import type { MeasureEntries } from './measure-entries'
import type { MeasurePoint } from './measure-model'
import type { MeasureTarget } from './toward-target-model'

const ITEM = 'flex items-center gap-2'
const PHONE_ITEM = 'flex items-center gap-4' // A row of the phone's bottom panel

function targetOf(from: MeasurePoint): Exclude<MeasureTarget, { kind: 'all' }> {
	return from.kind === 'map' ? { kind: 'point', at: { lat: from.lat, lon: from.lon } } : from
}

// « Mesurer depuis ici », « Voir qui est le plus proche » and, on a Moyen that has an
// itinerary, « Voir la zone d'accès »: under a right-click menu's own actions.
export function MeasureMenuItems({
	entries,
	from,
	onClose,
}: {
	entries: MeasureEntries | undefined // Absent where the map has no « Mesurer »
	from: MeasurePoint
	onClose: () => void
}) {
	const { t } = useTranslation()
	const phone = usePhoneMap()
	if (!entries?.available) return null
	const item = phone ? PHONE_ITEM : ITEM
	const icon = phone ? 'size-6' : 'size-3.5'
	const act = (run: () => void) => () => {
		onClose()
		run()
	}
	const assetId = from.kind === 'asset' ? from.id : null
	return (
		<>
			{/* Hidden when nothing comes before it. */}
			<hr className="my-1 border-border first:hidden" />
			<MapContextMenuItem className={item} onClick={act(() => entries.measureFrom(from))}>
				<Ruler className={icon} />
				{t('workspace.map.measure.fromHere')}
			</MapContextMenuItem>
			<MapContextMenuItem className={item} onClick={act(() => entries.nearestTo(targetOf(from)))}>
				<Waypoints className={icon} />
				{t('workspace.map.measure.nearestHere')}
			</MapContextMenuItem>
			{assetId && entries.hasArea(assetId) && (
				<MapContextMenuItem className={item} onClick={act(() => entries.accessOf([assetId], true))}>
					<Timer className={icon} />
					{t('workspace.map.measure.showAccess')}
				</MapContextMenuItem>
			)}
		</>
	)
}
