import { AlertTriangle, X } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity, View } from 'react-native'

import { Text } from '../components/Text'
import { useTheme } from '../theme'
import { useMapScreenStyles } from './MapScreen.styles'

interface Props {
	locatingStatus: { spinner: boolean; text: string } | null
	showRouteNotice: boolean
	onDismissRouteNotice: () => void
	isMyRouteComputing: boolean
	// « Hors de la carte téléchargée » and its button, last so it sits lowest and stays put.
	outsideZone?: ReactNode
}

// The passing messages, stacked in one column just above the bottom row: never on
// the SOS, never on a button, never on each other (an older layout budgeted a `bottom` per
// message). The route notice keeps its close button; the others are not tappable.
export function MapScreenMessages({
	locatingStatus,
	showRouteNotice,
	onDismissRouteNotice,
	isMyRouteComputing,
	outsideZone,
}: Props) {
	const styles = useMapScreenStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<View style={styles.messages} pointerEvents="box-none" testID="map-messages">
			{showRouteNotice && (
				<View style={styles.routeNotice} testID="route-suggestion-notice">
					<AlertTriangle size={14} color={colors.warning} />
					<Text style={styles.routeNoticeText}>{t('field.map.routeSuggestionNotice')}</Text>
					<TouchableOpacity
						style={styles.routeNoticeClose}
						onPress={onDismissRouteNotice}
						accessibilityRole="button"
						accessibilityLabel={t('field.map.dismissRouteNotice')}
					>
						<X size={16} color={colors.mutedForeground} />
					</TouchableOpacity>
				</View>
			)}
			{isMyRouteComputing && (
				<View style={styles.routeComputingPill} pointerEvents="none" testID="route-computing-pill">
					<ActivityIndicator size="small" color={colors.primary} />
					<Text style={styles.routeComputingPillText}>{t('field.map.routeComputing')}</Text>
				</View>
			)}
			{/* The spinner only for an assigned Moyen still awaiting its first fix. */}
			{locatingStatus && (
				<View style={styles.overlay} pointerEvents="none">
					{locatingStatus.spinner && <ActivityIndicator color={colors.primary} />}
					<Text style={styles.overlayText}>{locatingStatus.text}</Text>
				</View>
			)}
			{outsideZone}
		</View>
	)
}
