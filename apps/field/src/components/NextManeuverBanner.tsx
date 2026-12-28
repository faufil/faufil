import {
	ArrowUp,
	ArrowUpLeft,
	ArrowUpRight,
	CornerUpLeft,
	CornerUpRight,
	type LucideIcon,
	MapPin,
	RotateCcw,
	RotateCw,
} from 'lucide-react-native'
import { View } from 'react-native'

import { fontFamily, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

interface Props {
	// The ORS maneuver `type` — drives which direction glyph is shown. The label
	// itself is already localized by the caller (see lib/maneuver.ts); this
	// component stays presentational.
	maneuverType: number
	maneuver: string
	distanceLabel: string
}

// ORS maneuver type → a direction glyph. Grouped so the icon reads at a glance
// (a sharp/normal left both show a left corner); anything unmapped falls back to
// "straight ahead", never a missing icon.
const MANEUVER_ICON: Record<number, LucideIcon> = {
	0: CornerUpLeft, // left
	1: CornerUpRight, // right
	2: CornerUpLeft, // sharp left
	3: CornerUpRight, // sharp right
	4: ArrowUpLeft, // slight left
	5: ArrowUpRight, // slight right
	6: ArrowUp, // straight
	7: RotateCw, // roundabout enter
	8: RotateCw, // roundabout exit
	9: RotateCcw, // u-turn
	10: MapPin, // arrive
	11: ArrowUp, // depart
	12: ArrowUpLeft, // keep left
	13: ArrowUpRight, // keep right
}

// Navigation-mode "next instruction" strip, the field equivalent of the
// green bar atop Google Maps/Plans while navigating. The top half of the
// destination card while navigating (DestinationCard, planche 3). Purely
// presentational — MapScreen computes the maneuver/distance.
export function NextManeuverBanner({ maneuverType, maneuver, distanceLabel }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const Icon = MANEUVER_ICON[maneuverType] ?? ArrowUp
	return (
		<View style={styles.container} testID="next-maneuver-banner">
			<Icon size={32} strokeWidth={2.5} color={colors.primaryForeground} />
			<View style={styles.text}>
				<Text style={styles.distance}>{distanceLabel}</Text>
				<Text style={styles.maneuver} numberOfLines={2}>
					{maneuver}
				</Text>
			</View>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	container: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 14,
		minHeight: 68,
		backgroundColor: colors.primary,
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[4],
	},
	text: {
		flex: 1,
	},
	distance: {
		fontSize: 22,
		lineHeight: 26,
		fontFamily: fontFamily.semibold,
		color: colors.primaryForeground,
	},
	maneuver: {
		fontSize: 14,
		color: colors.primaryForeground,
	},
}))
