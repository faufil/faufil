import { formatDistanceMeters } from '@faufil/domain'
import { AlertTriangle } from 'lucide-react-native'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { AccessibilityInfo, View } from 'react-native'

import { fontFamily, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// Said once each time the crew leaves the route, not at every position: the distance
// changes with each one, so the banner is no live region. Called where the deviation is found
// (`useMyRoute`), not in the banner, which the card and the large text sheet both draw.
export function useAnnounceRouteDeviation(offRoute: boolean) {
	const { t } = useTranslation()
	// biome-ignore lint/correctness/useExhaustiveDependencies: `t` is read when it fires.
	useEffect(() => {
		if (offRoute)
			AccessibilityInfo.announceForAccessibility(t('field.destination.offRouteAnnounce'))
	}, [offRoute])
}

// Screen 10 of docs/design-refs/2634-tournee-mobile/: off the route
// without network, in the place of the next instruction.
export function RouteDeviationBanner({ distanceMeters }: { distanceMeters: number }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	return (
		<View style={styles.container} testID="route-deviation-banner">
			<AlertTriangle size={32} strokeWidth={2.5} color={colors.warningForeground} />
			<View style={styles.text}>
				<Text style={styles.distance}>
					{t('field.destination.offRoute', {
						distance: formatDistanceMeters(distanceMeters, i18n.language),
					})}
				</Text>
				<Text style={styles.hint} numberOfLines={2}>
					{t('field.destination.offRouteHint')}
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
		backgroundColor: colors.warning,
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[4],
	},
	text: { flex: 1 },
	distance: {
		fontSize: 22,
		lineHeight: 26,
		fontFamily: fontFamily.semibold,
		color: colors.warningForeground,
	},
	hint: { fontSize: 14, color: colors.warningForeground },
}))
