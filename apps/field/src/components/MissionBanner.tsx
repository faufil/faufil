import type { IconName } from '@faufil/domain'
import { ChevronRight, MapPin } from 'lucide-react-native'
import { TouchableOpacity, View } from 'react-native'
import { Text } from './Text'

import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import { ICON_COMPONENTS } from '../lib/icons'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'

interface Props {
	icon: IconName
	eyebrow: string
	title: string
	distanceLabel: string | null
	// pre-formatted ETA ("~12 min") from the routing pipeline's `durationSeconds`
	// (packages/shared/src/routing.ts). Absent, never a placeholder, until a route is known.
	etaLabel?: string
	onPress: () => void
	// "Voir le trajet": a second, independent affordance from `onPress`
	// (which opens the acknowledge/arrival sheet) — this one is for actually
	// seeing the route trace, which only the Map tab draws. Both label
	// and handler are required together; omit both if there's nowhere to send
	// the user yet (e.g. no destination coordinates).
	routeLabel?: string
	onPressRoute?: () => void
	embedded?: boolean // Inside a card with the Tournée's next point under it
}

// "MissionBanner" pattern — the assigned-mission/destination card, always amber
// whatever the POI type's color: amber is this app's fixed semantic for "an instruction, not
// an alert" (red is for destructive/error states).
export function MissionBanner({
	icon,
	eyebrow,
	title,
	distanceLabel,
	etaLabel,
	onPress,
	routeLabel,
	onPressRoute,
	embedded = false,
}: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	// A POI Type's icon key can come from a newer app version (@faufil/domain's icon.ts)
	// this build's ICON_COMPONENTS doesn't know yet — fall back rather than render `undefined`.
	const Icon = ICON_COMPONENTS[icon] ?? MapPin
	// `polite`: keyed on eyebrow+title, so a new destination assignment (the same
	// component, new props — not a fresh mount) still announces, but re-rendering with an
	// unrelated prop change (e.g. a fresh `etaLabel` beat) does not.
	useAnnounceOnAppear(`${eyebrow}. ${title}`)

	return (
		<TouchableOpacity
			style={[styles.container, embedded && styles.embedded]}
			onPress={onPress}
			accessibilityLiveRegion="polite"
		>
			<View style={styles.iconCircle}>
				<Icon color={colors.primaryForeground} size={16} />
			</View>
			<View style={styles.textColumn}>
				<Text style={styles.eyebrow} numberOfLines={1}>
					{eyebrow}
				</Text>
				{/* No « Accepté » pill: the acknowledgement is automatic. */}
				<Text style={styles.title} numberOfLines={1}>
					{title}
				</Text>
				{routeLabel !== undefined && onPressRoute && (
					<TouchableOpacity onPress={onPressRoute} hitSlop={8}>
						<Text style={styles.routeLink}>{routeLabel}</Text>
					</TouchableOpacity>
				)}
			</View>
			<View style={styles.trailing}>
				{etaLabel !== undefined && <Text style={styles.eta}>{etaLabel}</Text>}
				{distanceLabel !== null && <Text style={styles.distance}>{distanceLabel}</Text>}
				<ChevronRight color={colors.warningText} size={16} />
			</View>
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	container: {
		width: '100%',
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3] - 2,
		backgroundColor: colors.warningSurface,
		borderWidth: 1,
		borderColor: colors.warningDivider,
		borderRadius: radius.xl,
		padding: spacing[3] + 2,
	},
	iconCircle: {
		width: 30,
		height: 30,
		borderRadius: 15,
		backgroundColor: colors.warning,
		alignItems: 'center',
		justifyContent: 'center',
		flexShrink: 0,
	},
	embedded: { borderWidth: 0, borderRadius: 0 },
	textColumn: { flex: 1, minWidth: 0, gap: 2 },
	eyebrow: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.bold,
		color: colors.warningText,
	},
	title: {
		fontSize: fontSize.sm + 1,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	trailing: { flexDirection: 'row', alignItems: 'center', gap: spacing[1], flexShrink: 0 },
	distance: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.warningText,
	},
	eta: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.warningText,
	},
	routeLink: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.warningText,
		textDecorationLine: 'underline',
		marginTop: 1,
	},
}))
