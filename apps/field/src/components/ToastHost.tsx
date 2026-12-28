import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import { useScreenReaderEnabled } from '../hooks/useScreenReaderEnabled'
import { useToastCountdown } from '../hooks/useToastCountdown'
import { type ToastQueueState, toastDurationMs } from '../lib/toast-queue'
import { fontFamily, shadow, spacing, themedStyles } from '../theme'
import { Text } from './Text'
import { ToastToneIcon } from './ToastToneIcon'

// The app's one transient-message surface.
//
// Deliberately a host over a queue rather than another pill dropped into the map screen:
// App Terrain already had two of those ("Moyen localisé", "calcul d'itinéraire"), each
// with its own state and placement, and no answer for what happens when a second message
// is due — they simply overlapped. Those two are out of scope here, but this component is
// shaped to absorb them: a message, a tone, and an optional action.
//
// All the sequencing lives in ../lib/toast-queue (pure, tested). This renders the current
// one and owns exactly one thing React has to own: the timer.

const DEFAULT_BOTTOM = spacing[4] + spacing[10]

export function ToastHost({
	queue,
	onDismiss,
	onAction,
	bottom = DEFAULT_BOTTOM,
	hidden = false,
}: {
	queue: ToastQueueState
	// The current toast is finished — the queue advances.
	onDismiss: () => void
	// The action button was pressed, with the toast's own opaque `actionId`.
	onAction: (actionId: string) => void
	// A screen with its own control in the default slot lifts the toast above it
	// (the map's "+", which the default covered).
	bottom?: number
	// Not drawn, but still counting down: a screen hides it while something
	// else needs that strip (the map's open type rail), without replaying it later.
	hidden?: boolean
}) {
	const styles = useStyles()
	const { t } = useTranslation()
	const current = queue.current
	// While a screen reader is active, a toast reads exactly like an action
	// toast: it must not vanish mid-read, so it stays until replaced or dismissed by hand.
	const screenReaderActive = useScreenReaderEnabled()
	const duration = current ? toastDurationMs(current, screenReaderActive) : null
	useToastCountdown(current?.id, duration, onDismiss)

	// iOS half of announcing the toast (Android gets it for free from
	// `accessibilityLiveRegion` on `styles.host` below). Keyed on the toast's own
	// message text, not its id, so this stays in lockstep with what's actually rendered.
	useAnnounceOnAppear(current?.message ?? null)

	if (!current || hidden) return null

	return (
		// `polite`: a toast informs, it never interrupts an ongoing action (that
		// tier is reserved for UnavailableBanner, the one surface that actually cuts one).
		// Posed on this outer host View — the container that mounts/unmounts with the
		// toast itself — not on a child, per the ticket.
		<View
			style={[styles.host, { bottom }]}
			pointerEvents="box-none"
			testID="toast-host"
			accessibilityLiveRegion="polite"
		>
			<View style={styles.toast}>
				<ToastToneIcon tone={current.tone} />
				<Text style={styles.message} numberOfLines={2}>
					{current.message}
				</Text>
				{current.action && (
					<TouchableOpacity
						onPress={() => onAction(current.action?.actionId ?? '')}
						style={styles.action}
						testID="toast-action"
						accessibilityRole="button"
						accessibilityLabel={t(current.action.labelKey)}
					>
						<Text style={styles.actionText}>{t(current.action.labelKey)}</Text>
					</TouchableOpacity>
				)}
			</View>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	// Bottom of the screen, clear of the FAB column the map stacks on the right — the
	// ticket's "toast bas de carte". `box-none` above so the map keeps receiving every
	// touch that is not on the toast itself.
	host: {
		position: 'absolute',
		left: spacing[4],
		right: spacing[4],
		alignItems: 'center',
	},
	toast: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		width: '100%',
		minHeight: 52,
		backgroundColor: colors.card,
		paddingVertical: spacing[3],
		paddingHorizontal: spacing[4],
		borderRadius: 12,
		...shadow.md,
	},
	message: {
		flex: 1,
		fontSize: 16,
		fontFamily: fontFamily.medium,
		color: colors.cardForeground,
	},
	action: {
		// Gloved-hand target, same reasoning as the map's own controls.
		minHeight: 44,
		justifyContent: 'center',
		paddingHorizontal: spacing[2],
	},
	actionText: {
		fontSize: 16,
		fontFamily: fontFamily.semibold,
		color: colors.primary,
	},
}))
