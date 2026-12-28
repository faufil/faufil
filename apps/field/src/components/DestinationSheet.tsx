import { formatDistanceMeters } from '@faufil/domain'
import { X } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { useSheetOrigin } from '../lib/accessibility-focus'
import { maneuverLabel } from '../lib/maneuver'
import { fontFamily, radius, shadow, themedStyles, useTheme } from '../theme'
import type { DestinationCardProps } from './DestinationCard'
import { NavigateButton } from './NavigateButton'
import { NextManeuverBanner } from './NextManeuverBanner'
import { RouteDeviationBanner } from './RouteDeviationBanner'
import { Text } from './Text'

interface Props extends DestinationCardProps {
	// « En route · 1,2 km · 4 min », already joined by DestinationCard.
	status: string
}

// The destination card at a large system text size (planche 28): POI name, status
// and address at the bottom of the map, then the action on a full width row. The text opens
// the trip sheet, the button starts or stops navigation.
export function DestinationSheet({
	poiName,
	address,
	status,
	navigation,
	onOpen,
	onStartNavigation,
	onStopNavigation,
	navigateBlockedReason,
}: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const maneuver = navigation?.maneuver ?? null
	const deviation = navigation?.deviation ?? null
	const opener = useSheetOrigin(onOpen)
	return (
		<View style={styles.sheet} testID="destination-sheet" accessibilityLiveRegion="polite">
			{deviation && (
				<View style={styles.maneuver}>
					<RouteDeviationBanner distanceMeters={deviation.distanceMeters} />
				</View>
			)}
			{maneuver && (
				<View style={styles.maneuver}>
					<NextManeuverBanner
						maneuverType={maneuver.step.type}
						maneuver={maneuverLabel(maneuver.step, t)}
						distanceLabel={formatDistanceMeters(maneuver.distanceMeters, i18n.language)}
					/>
				</View>
			)}
			<TouchableOpacity
				{...opener}
				accessibilityRole="button"
				accessibilityLabel={[poiName, status, address].filter(Boolean).join(', ')}
				testID="destination-card-open"
			>
				<Text style={styles.name} numberOfLines={2} testID="destination-card-name">
					{poiName}
				</Text>
				{status !== '' && <Text style={styles.status}>{status}</Text>}
				{address && <Text style={styles.address}>{address}</Text>}
			</TouchableOpacity>
			{navigation ? (
				<TouchableOpacity
					style={styles.action}
					onPress={onStopNavigation}
					accessibilityRole="button"
					accessibilityLabel={t('field.destination.stop')}
					testID="destination-card-stop"
				>
					<X size={22} color={colors.foreground} />
					<Text style={styles.actionLabel}>{t('field.destination.stop')}</Text>
				</TouchableOpacity>
			) : (
				<NavigateButton
					style={styles.action}
					labelStyle={styles.actionLabel}
					icon={{ size: 22, color: colors.foreground }}
					onPress={onStartNavigation}
					blockedReason={navigateBlockedReason}
				/>
			)}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	sheet: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		gap: 12,
		paddingHorizontal: 16,
		paddingTop: 16,
		paddingBottom: 20,
		borderTopLeftRadius: radius.xl,
		borderTopRightRadius: radius.xl,
		backgroundColor: colors.background,
		...shadow.md,
	},
	maneuver: { borderRadius: radius.lg, overflow: 'hidden' },
	name: {
		fontSize: 24,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	status: {
		fontSize: 18,
		fontFamily: fontFamily.medium,
		color: colors.warningText,
	},
	address: { fontSize: 18, color: colors.mutedForeground },
	action: {
		minHeight: 56,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 8,
		paddingHorizontal: 16,
		borderRadius: radius.lg,
		backgroundColor: colors.secondary,
	},
	actionLabel: {
		fontSize: 18,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
}))
