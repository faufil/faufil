import { Info } from 'lucide-react-native'
import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Animated, Easing, TouchableOpacity, View } from 'react-native'

import { useAppStateActive } from '../hooks/useAppStateActive'
import type { TransmissionBadgeState } from '../lib/transmission-badge'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// One i18n key per transmission-badge state, same wording AssetScreen's
// own tracking pill uses. This duplicates that small map rather than
// importing AssetScreen's local copy: the "Moi" tab (a distinct, out-of-scope
// ticket) is expected to remove its own copy once this card takes over "Envoyer
// ma position maintenant" for good — see this ticket's own "Ce qui oblige ce
// ticket à précéder celui de « Moi »" note.
const TRANSMISSION_BADGE_LABEL: Record<TransmissionBadgeState, string> = {
	transmitting: 'field.asset.tracking',
	stalled: 'field.asset.trackingStalled',
	waiting: 'field.asset.trackingWaiting',
	paused: 'field.asset.trackingPaused',
}

// A softly pulsing dot for the one green ("transmitting") state — same
// component/reasoning as StatusHeroCard's own PulsingDot (Sentry FIELD-2:
// the interpolation is built once via useMemo, and the loop is foreground-gated
// so it never queues native animation frames while backgrounded). Duplicated
// rather than imported for the same "Moi tab stays untouched" reason as the
// label map above — StatusHeroCard's copy is private to that file.
function PulsingDot({ color }: { color: string }) {
	const styles = useStyles()
	const pulse = useRef(new Animated.Value(0)).current
	const appActive = useAppStateActive()
	useEffect(() => {
		if (!appActive) return
		const loop = Animated.loop(
			Animated.sequence([
				Animated.timing(pulse, {
					toValue: 1,
					duration: 700,
					easing: Easing.inOut(Easing.ease),
					useNativeDriver: true,
				}),
				Animated.timing(pulse, {
					toValue: 0,
					duration: 700,
					easing: Easing.inOut(Easing.ease),
					useNativeDriver: true,
				}),
			]),
		)
		loop.start()
		return () => loop.stop()
	}, [pulse, appActive])
	const opacity = useMemo(
		() => pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }),
		[pulse],
	)
	return <Animated.View style={[styles.dot, { backgroundColor: color, opacity }]} />
}

interface Props {
	state: TransmissionBadgeState
	onPress: () => void
}

// The single-row "Transmission de position" card: a status dot
// (pulsing green while transmitting, fixed amber otherwise) + the same wording
// as the "Moi" tab's badge + an info affordance that opens the detail sheet.
export function TransmissionStatusRow({ state, onPress }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const isAnomaly = state === 'stalled' || state === 'waiting'
	const dotColor = state === 'transmitting' ? colors.primary : colors.warning

	return (
		<TouchableOpacity
			style={styles.row}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={t(TRANSMISSION_BADGE_LABEL[state])}
		>
			{state === 'transmitting' ? (
				<PulsingDot color={dotColor} />
			) : (
				<View style={[styles.dot, { backgroundColor: dotColor }]} />
			)}
			<Text style={[styles.label, isAnomaly && styles.labelAnomaly]}>
				{t(TRANSMISSION_BADGE_LABEL[state])}
			</Text>
			<Info size={18} color={colors.mutedForeground} />
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: 48 },
	dot: { width: 10, height: 10, borderRadius: 5 },
	label: {
		flex: 1,
		fontSize: fontSize.sm,
		fontFamily: fontFamily.medium,
		color: colors.foreground,
	},
	labelAnomaly: { color: colors.warningStrong },
}))
