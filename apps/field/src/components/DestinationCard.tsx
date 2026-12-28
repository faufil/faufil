import { type IconName, type NextManeuver, formatDistanceMeters } from '@faufil/domain'
import { ChevronRight, MapPin, X } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import { useLargeText } from '../hooks/useLargeText'
import { useSheetOrigin } from '../lib/accessibility-focus'
import { ICON_COMPONENTS } from '../lib/icons'
import { maneuverLabel } from '../lib/maneuver'
import { joinStatusParts } from '../lib/trip-status'
import { fontFamily, shadow, themedStyles, useTheme } from '../theme'
import { DestinationSheet } from './DestinationSheet'
import { NavigateButton } from './NavigateButton'
import { NextManeuverBanner } from './NextManeuverBanner'
import { RouteDeviationBanner } from './RouteDeviationBanner'
import { Text } from './Text'

export interface DestinationCardProps {
	icon: IconName
	rank?: number | null // A stop of one's Tournée shows its rank in place of the icon
	poiName: string
	// Shown only in the large text sheet (planche 28); null when the POI has none.
	address: string | null
	// « En route », « Destination » or « Arrivé » (resolveDestinationEyebrow).
	eyebrow: string
	distanceLabel: string | null
	// The time left; null when no route duration is known, never « 0 min ».
	etaLabel: string | null
	// Set while navigating. `maneuver` is null when the route has no turn-by-turn steps, or
	// off the route without network (`deviation`: the time is hidden too).
	navigation: {
		maneuver: NextManeuver | null
		deviation?: { distanceMeters: number } | null
	} | null
	onOpen: () => void
	onStartNavigation: () => void
	onStopNavigation: () => void
	navigateBlockedReason?: string | null // A Pause (NavigateButton)
}

// The destination and the navigation in one card under the Operation's name
// (planches 1, 3 and 27 of docs/design-refs/1648-carte-terrain). The text opens the POI
// sheet, the button starts or stops navigation. At a large system text size it becomes
// DestinationSheet, placed by the caller at the bottom of the map (useLargeText).
export function DestinationCard(props: DestinationCardProps) {
	const styles = useStyles()
	const { colors } = useTheme()
	const {
		icon,
		poiName,
		eyebrow,
		distanceLabel,
		etaLabel,
		navigation,
		onOpen,
		onStartNavigation,
		onStopNavigation,
	} = props
	const { t, i18n } = useTranslation()
	const largeText = useLargeText()
	const opener = useSheetOrigin(onOpen) // Closing the sheet refocuses this card.
	// A destination POI Type's icon key can come from a newer app version.
	const Icon = ICON_COMPONENTS[icon] ?? MapPin
	// Keyed on the status and the name only, so a new distance does not re-announce.
	useAnnounceOnAppear(`${eyebrow}. ${poiName}`)
	const progress = joinStatusParts([distanceLabel, navigation?.deviation ? null : etaLabel])

	if (largeText) {
		const sheetStatus = joinStatusParts([navigation ? null : eyebrow, progress])
		return <DestinationSheet {...props} status={sheetStatus} />
	}

	if (navigation) {
		return (
			<View style={styles.navigating} testID="destination-card">
				{navigation.deviation && (
					<RouteDeviationBanner distanceMeters={navigation.deviation.distanceMeters} />
				)}
				{navigation.maneuver && (
					<NextManeuverBanner
						maneuverType={navigation.maneuver.step.type}
						maneuver={maneuverLabel(navigation.maneuver.step, t)}
						distanceLabel={formatDistanceMeters(navigation.maneuver.distanceMeters, i18n.language)}
					/>
				)}
				<View style={styles.navigatingRow}>
					<TouchableOpacity
						style={styles.navigatingOpen}
						{...opener}
						accessibilityRole="button"
						accessibilityLabel={joinStatusParts([poiName, progress])}
						testID="destination-card-open"
					>
						<Text
							style={styles.navigatingName}
							numberOfLines={1}
							ellipsizeMode="tail"
							testID="destination-card-name"
						>
							{poiName}
						</Text>
						{progress !== '' && (
							<Text style={styles.navigatingProgress} numberOfLines={1}>
								{progress}
							</Text>
						)}
					</TouchableOpacity>
					<TouchableOpacity
						style={styles.stop}
						onPress={onStopNavigation}
						accessibilityRole="button"
						accessibilityLabel={t('field.destination.stop')}
						testID="destination-card-stop"
					>
						<X size={18} color={colors.foreground} />
						<Text style={styles.stopLabel}>{t('field.destination.stop')}</Text>
					</TouchableOpacity>
				</View>
			</View>
		)
	}

	const status = joinStatusParts([eyebrow, progress])
	return (
		<View style={styles.card} testID="destination-card" accessibilityLiveRegion="polite">
			<TouchableOpacity
				style={styles.open}
				{...opener}
				accessibilityRole="button"
				accessibilityLabel={`${poiName}, ${status}`}
				testID="destination-card-open"
			>
				<View style={styles.iconCircle}>
					{props.rank ? (
						<Text style={styles.rank} testID="destination-card-rank">
							{props.rank}
						</Text>
					) : (
						<Icon color={colors.warningForeground} size={18} />
					)}
				</View>
				<View style={styles.textColumn}>
					<Text style={styles.status} numberOfLines={1}>
						{status}
					</Text>
					<View style={styles.nameRow}>
						<Text
							style={styles.name}
							numberOfLines={1}
							ellipsizeMode="tail"
							testID="destination-card-name"
						>
							{poiName}
						</Text>
						<ChevronRight color={colors.mutedForeground} size={16} />
					</View>
				</View>
			</TouchableOpacity>
			<NavigateButton
				style={styles.navigate}
				labelStyle={styles.navigateLabel}
				icon={{ size: 16, color: colors.primaryForeground }}
				onPress={onStartNavigation}
				blockedReason={props.navigateBlockedReason}
			/>
		</View>
	)
}

const CARD_RADIUS = 14

const useStyles = themedStyles((colors) => ({
	card: {
		minHeight: 60,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		paddingRight: 8,
		borderRadius: CARD_RADIUS,
		backgroundColor: colors.floatingCard,
		...shadow.md,
	},
	open: {
		flex: 1,
		minWidth: 0,
		minHeight: 60,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		paddingLeft: 12,
		paddingVertical: 6,
	},
	iconCircle: {
		width: 36,
		height: 36,
		borderRadius: 18,
		backgroundColor: colors.warning,
		alignItems: 'center',
		justifyContent: 'center',
		flexShrink: 0,
	},
	rank: { fontSize: 16, fontFamily: fontFamily.semibold, color: colors.warningForeground },
	textColumn: { flex: 1, minWidth: 0, gap: 1 },
	status: {
		fontSize: 13,
		fontFamily: fontFamily.medium,
		color: colors.warningText,
	},
	nameRow: { flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 0 },
	name: {
		flexShrink: 1,
		fontSize: 16,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	navigate: {
		flexShrink: 0,
		minHeight: 44,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		paddingHorizontal: 14,
		borderRadius: 10,
		backgroundColor: colors.primary,
	},
	navigateLabel: {
		fontSize: 14,
		fontFamily: fontFamily.semibold,
		color: colors.primaryForeground,
	},
	navigating: {
		borderRadius: CARD_RADIUS,
		overflow: 'hidden',
		...shadow.md,
	},
	navigatingRow: {
		minHeight: 52,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		paddingLeft: 16,
		paddingRight: 4,
		backgroundColor: colors.floatingBanner,
	},
	navigatingOpen: {
		flex: 1,
		minWidth: 0,
		minHeight: 44,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
	},
	navigatingName: {
		flexShrink: 1,
		fontSize: 15,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	navigatingProgress: {
		flexShrink: 0,
		fontSize: 14,
		color: colors.warningText,
	},
	stop: {
		flexShrink: 0,
		minHeight: 44,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		paddingHorizontal: 12,
	},
	stopLabel: {
		fontSize: 14,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
}))
