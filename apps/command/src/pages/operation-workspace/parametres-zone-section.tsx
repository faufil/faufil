import { useTranslation } from 'react-i18next'

import { AvoidanceRadiusCard } from './avoidance-radius-card'
import type { OperationRow } from './dialogs'
import { PerimeterCard } from './perimeter-card'
import { AvoidanceRadiusValue } from './perimeter-values'

interface ZoneSectionProps {
	operation: OperationRow
	// Both are an Operation Admin's (`operation.update` runs
	// `requireOperationAdmin`), on an open Operation (parametres-access.ts).
	editable: boolean
}

// « Zone et itinéraires » : the Périmètre on its map, and the distance
// itineraries keep from dangerous POI. Why it is read-only is the banner's to say.
export function ZoneSection({ operation, editable }: ZoneSectionProps) {
	const { t } = useTranslation()
	const notice =
		!editable && !operation.perimeter ? t('workspace.parametres.perimeterNotSet') : null

	return (
		<div className="flex max-w-5xl flex-col gap-4">
			<PerimeterCard operation={operation} editable={editable} notice={notice} />
			{editable ? (
				<AvoidanceRadiusCard operation={operation} disabled={false} />
			) : (
				<AvoidanceRadiusValue radiusMeters={operation.dangerousPoiAvoidanceRadiusMeters} />
			)}
		</div>
	)
}
