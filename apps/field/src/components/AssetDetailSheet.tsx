import { formatAgeSince } from '@faufil/i18n'
import { Users } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useRelativeTimeLabel } from '../hooks/useRelativeTimeLabel'
import { resolveAssetStatusLabel } from '../lib/asset-status-label'
import { resolveIconColor } from '../lib/contrast-color'
import { formatDistanceMeters, haversineDistanceMeters } from '../lib/geo'
import { AssetDetailCrew } from './AssetDetailCrew'
import { MapSheet } from './MapSheet'
import { SheetHeader } from './MapSheetParts'

export interface AssetDetail {
	name: string
	status: { label: string | null; code: string | null; color: string }
	crew: { userName: string; userImage: string | null }[]
	lastCapturedAt: Date | null
	lat: number
	lon: number
}

interface Props {
	visible: boolean
	asset: AssetDetail | null
	selfReading: { lat: number; lon: number } | null
	onClose: () => void
}

// A Moyen tapped on the map (planche 23): its Status and how far it is, when
// its position was last sent, then its crew or « Sans utilisateur ».
export function AssetDetailSheet({ visible, asset, selfReading, onClose }: Props) {
	const { t, i18n } = useTranslation()
	// Keeps « il y a 2 min » current while the sheet stays open.
	useRelativeTimeLabel(asset?.lastCapturedAt ?? null)

	if (!asset) return null
	const distance = selfReading
		? formatDistanceMeters(haversineDistanceMeters(selfReading, asset), i18n.language)
		: null
	const status = [resolveAssetStatusLabel(t, asset.status), distance]
		.filter((part) => part)
		.join(' · ')
	const position = asset.lastCapturedAt
		? t('field.assetDetail.positionAgo', { age: formatAgeSince(t, asset.lastCapturedAt) })
		: null

	return (
		<MapSheet
			visible={visible}
			onClose={onClose}
			header={
				<SheetHeader
					icon={<Users size={22} color={resolveIconColor(asset.status.color)} />}
					iconColor={asset.status.color}
					title={asset.name}
					status={status}
					detail={position}
					onClose={onClose}
				/>
			}
		>
			<AssetDetailCrew crew={asset.crew} />
		</MapSheet>
	)
}
