import type { IconName } from '@faufil/domain'
import { MapPin } from 'lucide-react-native'
import { TouchableOpacity, View } from 'react-native'

import { statusTextColor } from '../lib/status-text-color'
import { fontFamily, spacing, themedStyles, useTheme } from '../theme'
import { AssetTypeRing } from './AssetTypeRing'
import { Text } from './Text'

interface Props {
	name: string
	icon: IconName | undefined
	statusColor: string
	statusLabel: string
	// Empty when the Moyen is named after its only crew member (`crewLine`).
	crewLine: string
	// Pre-translated, like every string here: « Sans position » and « Voir sur la carte ».
	noPositionLabel: string
	showOnMapHint: string
	// Null without a known position: the row is then no button.
	onShowOnMap: (() => void) | null
}

// A « Sur le terrain » row (maquette 02): the Type icon ringed in the status color,
// the name, then « Statut · équipage ». Touching it shows the Moyen on the Map; without a
// position it reads « Sans position » and is not a button. One element for a screen reader.
export function AssetRow({
	name,
	icon,
	statusColor,
	statusLabel,
	crewLine,
	noPositionLabel,
	showOnMapHint,
	onShowOnMap,
}: Props) {
	const styles = useStyles()
	const { scheme, colors } = useTheme()
	const spoken = [name, statusLabel, crewLine].filter(Boolean).join(', ')
	const content = (
		<>
			<AssetTypeRing icon={icon} statusColor={statusColor} size="small" />
			<View style={styles.text}>
				<Text style={styles.name}>{name}</Text>
				<Text style={styles.secondary}>
					<Text style={[styles.status, { color: statusTextColor(statusColor, scheme, colors) }]}>
						{statusLabel}
					</Text>
					{crewLine ? ` · ${crewLine}` : null}
				</Text>
			</View>
		</>
	)
	if (!onShowOnMap) {
		return (
			<View style={styles.row} accessible accessibilityLabel={`${spoken}, ${noPositionLabel}`}>
				{content}
				<Text style={styles.noPosition}>{noPositionLabel}</Text>
			</View>
		)
	}
	return (
		<TouchableOpacity
			style={styles.row}
			onPress={onShowOnMap}
			accessibilityRole="button"
			accessibilityLabel={spoken}
			accessibilityHint={showOnMapHint}
		>
			{content}
			<MapPin size={20} color={colors.primaryStrong} />
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	// Maquette 02: min 64 px, 10/16/10/12 padding, 12 px between the parts.
	row: {
		minHeight: 64,
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		paddingVertical: 10,
		paddingLeft: spacing[3],
		paddingRight: spacing[4],
	},
	text: { flex: 1, minWidth: 0, gap: 2 },
	name: { fontSize: 16, fontFamily: fontFamily.bold, color: colors.foreground },
	secondary: { fontSize: 14, color: colors.mutedForeground },
	status: { fontFamily: fontFamily.bold },
	noPosition: { fontSize: 13, color: colors.mutedForeground, flexShrink: 0, maxWidth: '35%' },
}))
