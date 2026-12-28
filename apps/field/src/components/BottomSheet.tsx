import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
	Animated,
	KeyboardAvoidingView,
	Modal,
	Platform,
	ScrollView,
	StyleSheet,
	TouchableOpacity,
	View,
} from 'react-native'

import { useAnimatedSheetVisibility } from '../hooks/useAnimatedSheetVisibility'
import { useModalDismissal } from '../hooks/useModalDismissal'
import { useSafeAreaBottomInset } from '../hooks/useSafeAreaBottomInset'
import { radius, shadow, spacing, themedStyles } from '../theme'

interface Props {
	visible: boolean
	onClose: () => void
	// Fired once this sheet has finished closing (its exit animation, then on iOS
	// its `Modal` too). Chain "close this sheet, then open another" or a picker on it,
	// never on `onClose`: iOS refuses to present over a `Modal` still on screen.
	onDismissed?: () => void
	children: ReactNode
	footer?: ReactNode // Pinned under the scrolling content
}

// Overshoot distance for the slide-in start position — doesn't need to match
// the sheet's actual (content-dependent) height, only to guarantee it starts
// fully below the visible frame on any phone screen.
const OFFSCREEN_TRANSLATE_Y = 600

// Shared bottom-anchored sheet chrome (handle, top-corner radius, shadow,
// scrim, slide-up entrance) per the App Terrain design patterns spec's
// "BottomSheet" pattern — extracted from three near-identical
// hand-rolled `Modal` implementations (ChangeAssetSheet, PoiDestinationSheet,
// ServerPickerModal). No `@gorhom/bottom-sheet` dependency: the pattern only
// calls for a translate-in/out entrance, not drag-to-dismiss, so core
// `Modal` + `Animated` covers it without adding a new native dependency.
// The pattern's mockup also specifies a 1px backdrop blur — skipped, since
// RN has no built-in blur and adding one (e.g. `@react-native-community/blur`)
// for a 1px effect isn't worth a new native dependency; the scrim's opacity
// alone still matches the spec's darkness.
export function BottomSheet({ visible, onClose, onDismissed, children, footer }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const dismissal = useModalDismissal(visible, onDismissed)
	const { mounted, progress } = useAnimatedSheetVisibility(visible, dismissal.onClosed)
	// The last row of every sheet (Supprimer, Confirmer, Fermer…) could
	// land inside the system gesture area: only the top inset was ever handled
	// (useSafeAreaTopInset). `Modal` is its own window, so this can't be
	// left to the screen underneath.
	const bottomInset = useSafeAreaBottomInset()

	// /Sentry FIELD-2 — built once per `progress` instance (a `useRef`, stable for the
	// component's lifetime), not inline in `style`: a sheet re-rendering while open used to
	// fabricate a fresh `AnimatedInterpolation`, each emitting its own `createAnimatedNode`
	// (same shape as `StatusHeroCard`'s `PulsingDot`).
	const translateY = useMemo(
		() => progress.interpolate({ inputRange: [0, 1], outputRange: [OFFSCREEN_TRANSLATE_Y, 0] }),
		[progress],
	)
	// The scrim used to be a static `backgroundColor` on `backdrop`, present the
	// instant the `Modal` mounted and gone the instant it unmounted: the sheet slid in
	// smoothly while the darkening behind it popped. Same `progress` value as `translateY`
	// above (already native-driven, so the two stay in lockstep at the same 180ms), same
	// memo precaution.
	const backdropOpacity = useMemo(
		() => progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
		[progress],
	)

	if (!mounted && !dismissal.waiting) return null

	return (
		<Modal
			visible={mounted}
			transparent
			animationType="none"
			onRequestClose={onClose}
			onDismiss={dismissal.onModalDismiss}
		>
			{/* The virtual keyboard used to cover the sheet's inputs. RN's
			`Modal` is its own window, so the Activity's `adjustResize` soft-input
			mode never reaches this content; a `KeyboardAvoidingView` is the only
			thing that lifts the bottom-anchored sheet above the keyboard. Wrapping
			it here fixes every sheet (CreatePoi, ChangeAsset, PoiDestination,
			ZoneDetails, ServerPicker) at once. `padding` on iOS / `height` on
			Android is the combination that keeps the flex-end sheet fully visible
			on both platforms. */}
			<KeyboardAvoidingView
				style={styles.backdrop}
				behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
			>
				{/* The dark fill lives on its own animated layer, behind the scrim's
				    touch target, rather than on `backdrop` itself: `backdrop` also carries the
				    static flex-end layout that positions the sheet, which must never animate.
				    `pointerEvents="none"` keeps this layer out of the touch/accessibility tree —
				    the TouchableOpacity below it, same size, is what actually closes the sheet. */}
				<Animated.View
					pointerEvents="none"
					style={[StyleSheet.absoluteFill, styles.scrim, { opacity: backdropOpacity }]}
				/>
				<TouchableOpacity
					testID="bottom-sheet-scrim"
					style={StyleSheet.absoluteFill}
					activeOpacity={1}
					onPress={onClose}
					accessibilityRole="button"
					accessibilityLabel={t('common.close')}
				/>
				<Animated.View
					testID="bottom-sheet"
					style={[
						styles.sheet,
						{ paddingBottom: spacing[5] + bottomInset, transform: [{ translateY }] },
					]}
				>
					<View style={styles.handle} />
					{/* Bounded by the sheet's existing 80% maxHeight: a short sheet
					keeps its exact current rendering (`flexGrow: 1` on the content
					container means it never visibly scrolls), a tall one now scrolls
					instead of clipping its last row. `keyboardShouldPersistTaps="handled"`
					so a first tap on a button while a sheet's own input has the keyboard
					open still fires that button, rather than only dismissing the keyboard
					(same defect class as CreatePoiSheet's type chips). */}
					<ScrollView
						contentContainerStyle={styles.scrollContent}
						keyboardShouldPersistTaps="handled"
					>
						{children}
					</ScrollView>
					{footer ? <View style={styles.footer}>{footer}</View> : null}
				</Animated.View>
			</KeyboardAvoidingView>
		</Modal>
	)
}

const useStyles = themedStyles((colors) => ({
	backdrop: {
		flex: 1,
		justifyContent: 'flex-end',
	},
	// Split off `backdrop` so the fill can animate independently of the
	// static flex-end layout above. 0.32 opacity matches the design patterns
	// spec's own scrim value exactly (`oklch(0 0 0 / 0.32)`) — a deliberate change
	// from the three sheets' previous individual 0.4, not an oversight. It is
	// not a themed color: `check-field-design-system.mjs` exempts this file for it.
	scrim: {
		backgroundColor: 'rgba(0, 0, 0, 0.32)',
	},
	sheet: {
		backgroundColor: colors.card,
		borderTopLeftRadius: radius['2xl'],
		borderTopRightRadius: radius['2xl'],
		paddingTop: spacing[3],
		// paddingBottom is set inline: spacing[5] plus the device's own bottom
		// safe-area inset — the constant here would only ever be the
		// no-inset case.
		paddingHorizontal: spacing[5],
		maxHeight: '80%',
		gap: spacing[3],
		...shadow.lg,
	},
	// Gap moved off `sheet` (which only spaces the handle from the ScrollView now)
	// onto the scrollable content, to keep the spacing between the sheet's rows.
	scrollContent: { flexGrow: 1, gap: spacing[3] },
	footer: { paddingTop: spacing[3] },
	handle: {
		width: 36,
		height: 4,
		// No `radius.full` token exists in @faufil/design-tokens (RN radii scale
		// stops at `2xl`/`3xl`/`4xl`) — `xl` (14px) already exceeds half this
		// bar's height, so it fully rounds it, same reasoning as the pill
		// shapes elsewhere in this app (statusPill, acknowledgedPill).
		borderRadius: radius.xl,
		backgroundColor: colors.sheetHandle,
		alignSelf: 'center',
		marginBottom: spacing[1],
	},
}))
