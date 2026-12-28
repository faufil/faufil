import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import type { PoiTypeRow } from '@/components/type-dialogs'
import { resolvePoiColorOnWhite } from '@/lib/poi-marker-color'

import type { PoiRow } from './dialogs'

// Pastille blanche, contour et icône à la couleur du Type, pour qu'un POI ne se
// confonde plus avec un Moyen (forme pleine). Le danger passe par le badge « ! ».
export function PoiMarkerBadge({
	poi,
	poiType,
}: {
	poi: Pick<PoiRow, 'dangerous'>
	poiType: Pick<PoiTypeRow, 'icon' | 'color'> | undefined
}) {
	const { t } = useTranslation()
	// An unrecognized icon key (down-level app version, see @faufil/domain's
	// icon.ts) must fall back the same as a missing Type, never render `undefined`.
	const PoiTypeIcon = (poiType && ICON_COMPONENTS[poiType.icon]) ?? ICON_COMPONENTS.MapPin
	const typeColor = resolvePoiColorOnWhite(poiType?.color ?? 'var(--primary)')

	return (
		<span
			data-testid="poi-marker-badge"
			className="relative flex size-6 items-center justify-center rounded-full bg-white shadow"
			style={{
				borderWidth: '2.5px',
				borderStyle: 'solid',
				borderColor: typeColor,
				color: typeColor,
			}}
		>
			<PoiTypeIcon className="size-3.5" />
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
	)
}
