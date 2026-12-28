import { formatAgeSince } from '@faufil/i18n'
import { Users } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useRelativeTimeLabel } from '../hooks/useRelativeTimeLabel'
import { resolveAssetStatusLabel } from '../lib/asset-status-label'
import { resolveIconColor } from '../lib/contrast-color'
import { formatDistanceMeters, haversineDistanceMeters } from '../lib/geo'
import { themedStyles } from '../theme'
import { Avatar } from './Avatar'
import { MapSheet } from './MapSheet'
import { SheetHeader } from './MapSheetParts'
import { Text } from './Text'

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
// its position was last sent, then its crew.
export function AssetDetailSheet({ visible, asset, selfReading, onClose }: Props) {
	const styles = useStyles()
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
			{asset.crew.map((member, index) => (
				<View key={`${member.userName}-${index}`} style={styles.crewRow}>
					{/* The photo, initials without one (maquette 06). */}
					<Avatar name={member.userName} imageUrl={member.userImage} size={40} decorative />
					<Text style={styles.crewName} numberOfLines={1}>
						{member.userName}
					</Text>
				</View>
			))}
		</MapSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	crewRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
	crewName: { flex: 1, fontSize: 16, color: colors.foreground },
}))
