import type { ZoneKind, ZoneStatus } from '@faufil/domain'
import { Info, TriangleAlert } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { resolveIconColor } from '../lib/contrast-color'
import { mapColors } from '../theme/map-colors'
import { MapSheet } from './MapSheet'
import { SheetHeader } from './MapSheetParts'

interface ZoneInfo {
	id: string
	name: string
	type: ZoneKind
	status: ZoneStatus
}

interface ZoneTypeInfo {
	name: string
	strokeColor: string
}

interface Props {
	visible: boolean
	zone: ZoneInfo | null
	zoneType: ZoneTypeInfo | null
	onClose: () => void
}

// A Zone tapped on the map (planche 23): its kind under its name, its Zone
// Type below. The map only draws active Zones, so there is no status to show.
export function ZoneDetailsSheet({ visible, zone, zoneType, onClose }: Props) {
	const { t } = useTranslation()
	if (!zone) return null

	const forbidden = zone.type === 'interdite'
	const iconColor = zoneType?.strokeColor ?? mapColors.untypedZone
	const Icon = forbidden ? TriangleAlert : Info
	return (
		<MapSheet
			visible={visible}
			onClose={onClose}
			header={
				<SheetHeader
					icon={<Icon size={22} color={resolveIconColor(iconColor)} />}
					iconColor={iconColor}
					title={zone.name}
					status={forbidden ? t('field.zone.kindForbidden') : t('field.zone.kindInformation')}
					detail={zoneType?.name}
					onClose={onClose}
				/>
			}
		/>
	)
}
