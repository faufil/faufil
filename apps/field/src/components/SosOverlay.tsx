import { Check, Hand } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'

import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import { SOS_HOLD_MS, type SosHoldPhase, type SosScreenState } from '../hooks/useSosHold'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { useLightStatusBar } from '../theme/light-status-bar'
import { type SosButtonFrame, SosButtonLabel, useSosButtonStyles } from './SosButton'
import { Text } from './Text'

interface Props {
	phase: SosHoldPhase
	buttonFrame: SosButtonFrame | null
}

const RING_SIZE = 136
const RING_WIDTH = 10
const RING_RADIUS = (RING_SIZE - RING_WIDTH) / 2
const RING_LENGTH = 2 * Math.PI * RING_RADIUS
const HALO = 6

const AnimatedCircle = Animated.createAnimatedComponent(Circle)

// The whole screen while a SOS is being held, given up or just sent. It never takes
// the touch while the finger is down: the button underneath keeps it, and a copy drawn above
// the veil stays under the finger.
export function SosOverlay({ phase, buttonFrame }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const root = useRef<View>(null)
	const [origin, setOrigin] = useState({ x: 0, y: 0 })

	const announcement = useAnnouncement(phase)
	useAnnounceOnAppear(announcement, 'assertive')

	if (phase.kind === 'idle') return null
	if (phase.kind === 'triggered') return <TriggeredScreen delivery={phase.delivery} />

	const secondsLeft = phase.kind === 'holding' ? phase.secondsLeft : null
	const holding = secondsLeft !== null
	return (
		<View
			ref={root}
			style={StyleSheet.absoluteFill}
			pointerEvents="none"
			onLayout={() => root.current?.measureInWindow((x, y) => setOrigin({ x, y }))}
			accessibilityLiveRegion="assertive"
			accessibilityLabel={announcement ?? undefined}
			testID={`sos-overlay-${phase.kind}`}
		>
			<View style={[StyleSheet.absoluteFill, styles.veil]} />
			<View style={styles.center}>
				<Ring secondsLeft={secondsLeft}>
					{holding ? (
						<>
							<Text style={styles.count}>{secondsLeft}</Text>
							<Text style={styles.unit}>{t('field.sos.holdUnit')}</Text>
						</>
					) : (
						<Hand size={52} color={colors.destructiveForeground} />
					)}
				</Ring>
				<Text style={styles.title}>
					{t(holding ? 'field.sos.holdTitle' : 'field.sos.shortTitle')}
				</Text>
				<Text style={styles.body}>
					{holding
						? t('field.sos.holdRemaining', { seconds: secondsLeft })
						: t('field.sos.shortBody')}
				</Text>
				{holding && <Text style={styles.hint}>{t('field.sos.holdCancel')}</Text>}
			</View>
			{buttonFrame && <ButtonCopy frame={buttonFrame} origin={origin} ringed={holding} />}
		</View>
	)
}

// The SOS button, redrawn above the veil where it sits, ringed while the finger is down.
function ButtonCopy({
	frame,
	origin,
	ringed,
}: {
	frame: SosButtonFrame
	origin: { x: number; y: number }
	ringed: boolean
}) {
	const styles = useStyles()
	const sosButtonStyles = useSosButtonStyles()
	const halo = ringed ? HALO : 0
	return (
		<View
			style={[
				styles.buttonSlot,
				ringed && styles.halo,
				{
					left: frame.x - origin.x - halo,
					top: frame.y - origin.y - halo,
					width: frame.width + 2 * halo,
					height: frame.height + 2 * halo,
					borderRadius: frame.height / 2 + halo,
				},
			]}
		>
			<View style={[sosButtonStyles.button, styles.buttonCopy, ringed && styles.buttonRing]}>
				<SosButtonLabel />
			</View>
		</View>
	)
}

function useAnnouncement(phase: SosHoldPhase): string | null {
	const { t } = useTranslation()
	switch (phase.kind) {
		case 'idle':
			return null
		case 'holding':
			return t('field.sos.holdAnnounce', { seconds: phase.secondsLeft })
		case 'aborted':
			return t('field.sos.shortBody')
		case 'triggered':
			return t(`field.sos.${phase.delivery}Title`)
	}
}

function TriggeredScreen({ delivery }: { delivery: SosScreenState }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	useLightStatusBar() // Whatever the theme
	return (
		<View
			style={[StyleSheet.absoluteFill, styles.triggered]}
			accessibilityRole="alert"
			accessibilityLiveRegion="assertive"
			testID="sos-overlay-triggered"
		>
			{delivery === 'sent' && (
				<View style={styles.badge}>
					<View style={[StyleSheet.absoluteFill, styles.badgeFill]} />
					<Check size={64} color={colors.destructiveForeground} />
				</View>
			)}
			<Text style={styles.triggeredTitle}>{t(`field.sos.${delivery}Title`)}</Text>
			<Text style={styles.triggeredBody}>{t(`field.sos.${delivery}Body`)}</Text>
		</View>
	)
}

// Fills over the hold (empty once released), jumps once a second with « Réduire les animations ».
type RingProps = { secondsLeft: number | null; children: React.ReactNode }
function Ring({ secondsLeft, children }: RingProps) {
	const styles = useStyles()
	const { colors } = useTheme()
	const progressing = secondsLeft !== null
	const progress = useRef(new Animated.Value(0)).current
	const [reduceMotion, setReduceMotion] = useState(false)
	useEffect(() => {
		void AccessibilityInfo.isReduceMotionEnabled()?.then(setReduceMotion)
	}, [])

	useEffect(() => {
		progress.setValue(0)
		if (!progressing || reduceMotion) return
		const animation = Animated.timing(progress, {
			toValue: 1,
			duration: SOS_HOLD_MS,
			easing: Easing.linear,
			useNativeDriver: false,
		})
		animation.start()
		return () => animation.stop()
	}, [progressing, reduceMotion, progress])

	// Built once per `progress`, not on each render.
	const filling = useMemo(
		() => progress.interpolate({ inputRange: [0, 1], outputRange: [RING_LENGTH, 0] }),
		[progress],
	)
	const offset = reduceMotion ? RING_LENGTH * ((secondsLeft ?? 0) / (SOS_HOLD_MS / 1000)) : filling

	return (
		<View style={styles.ring}>
			<Svg width={RING_SIZE} height={RING_SIZE} style={StyleSheet.absoluteFill}>
				<Circle
					cx={RING_SIZE / 2}
					cy={RING_SIZE / 2}
					r={RING_RADIUS}
					stroke={colors.destructiveForeground}
					strokeOpacity={0.2}
					strokeWidth={RING_WIDTH}
					fill="none"
				/>
				{progressing && (
					<AnimatedCircle
						cx={RING_SIZE / 2}
						cy={RING_SIZE / 2}
						r={RING_RADIUS}
						stroke={colors.dangerFill}
						strokeWidth={RING_WIDTH}
						strokeLinecap="round"
						strokeDasharray={RING_LENGTH}
						strokeDashoffset={offset}
						rotation={-90}
						origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
						fill="none"
					/>
				)}
			</Svg>
			{children}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	veil: { backgroundColor: colors.scrim, opacity: 0.8 },
	center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing[4] },
	ring: {
		width: RING_SIZE,
		height: RING_SIZE,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: spacing[8],
	},
	count: {
		fontSize: 52,
		fontFamily: fontFamily.bold,
		color: colors.destructiveForeground,
	},
	unit: { fontSize: fontSize.sm, color: colors.destructiveForeground, opacity: 0.7 },
	title: {
		fontSize: fontSize['2xl'],
		fontFamily: fontFamily.heading.bold,
		color: colors.destructiveForeground,
		textAlign: 'center',
	},
	body: {
		fontSize: fontSize.base,
		color: colors.destructiveForeground,
		textAlign: 'center',
		marginTop: spacing[1],
	},
	hint: {
		fontSize: fontSize.sm,
		color: colors.destructiveForeground,
		opacity: 0.7,
		marginTop: spacing[4],
	},
	buttonSlot: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
	halo: { backgroundColor: colors.dangerFillEdge },
	buttonCopy: { alignSelf: 'stretch', flex: 1 },
	buttonRing: { margin: 2, borderWidth: 4, borderColor: colors.destructiveForeground },
	triggered: {
		backgroundColor: colors.dangerFill,
		alignItems: 'center',
		justifyContent: 'center',
		padding: spacing[8],
		gap: spacing[2],
	},
	badge: {
		width: 120,
		height: 120,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: spacing[4],
	},
	badgeFill: { backgroundColor: colors.destructiveForeground, opacity: 0.18, borderRadius: 60 },
	triggeredTitle: {
		fontSize: fontSize['3xl'],
		fontFamily: fontFamily.heading.bold,
		color: colors.destructiveForeground,
		textAlign: 'center',
	},
	triggeredBody: {
		fontSize: fontSize.base,
		color: colors.destructiveForeground,
		textAlign: 'center',
	},
}))
