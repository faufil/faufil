import { CloudOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { formatAgeSince } from '@faufil/i18n'
import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

interface Props {
	// How long the Liaison has been down, in ms. Null when nothing has been observed
	// yet — the banner then says the plain sentence without a duration rather than
	// inventing "coupé depuis 0 s".
	downForMs: number | null
	// Injected by the caller (App.tsx's RootNavigator), same shape as
	// UnavailableBanner's own `onPress`: the banner does not reach for the query
	// client itself.
	onPress: () => void
	// App.tsx's own `useSafeAreaTopInset()` read, so the strip clears the
	// status bar/notch on every screen it now overlays rather than only the ones that
	// happened to already reserve that space in their own layout.
	topInset: number
}

// The cross-app Liaison indicator.
//
// Mounted once at RootNavigator (App.tsx), above the Stack.Navigator
// rather than inside MainTabs' `tabBar` render prop: a crew member stuck on the Login
// or OperationPicker screen offline needs to see this exactly as much as one already
// inside an Operation. That move traded the old bottom-anchored, tab-bar-aware
// position (no absolute positioning needed there) for a `position: absolute` overlay
// below the safe area, since not every screen it now covers has a tab bar to sit
// above.
//
// Two things distinguish it from UnavailableBanner, the sibling this
// was originally built on:
//   - it is `destructive`, not `warning`. "Moyen indisponible" is a state the crew
//     chose; this one is a failure they did not, and which invalidates what every
//     other screen is showing.
//   - **it says since when.** "coupé depuis 20 s" and "coupé depuis 12 min" do not
//     call for the same reaction — the first is worth waiting out, the second means
//     the PC has not seen you for twelve minutes.
//
// Invisible while the Liaison holds (the caller gates the render): a banner that is
// always there interrupts nothing.
//
// Used to also carry a second line naming the age of restored
// reference-data cache, gated on this banner already being visible. Moved
// out to RestoredCacheNotice.tsx, mounted per-view instead: "the Liaison is down" and
// "this view is still showing restored, unrefreshed data" are different facts that
// often coincide but are not the same one — a view can restore old data while the
// Liaison is perfectly up (the relevant `useQuery` just hasn't refired yet), a case this
// banner structurally cannot show since the caller only renders it while the Liaison is
// down. See useRestoredCacheAge.ts for the full reasoning.
export function LiaisonBanner({ downForMs, onPress, topInset }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	// Reuses the shared escalating s → min → h formatter, the same one the App PC's
	// freshness labels go through, so the two apps phrase an age the same way.
	const body =
		downForMs === null
			? t('field.liaison.lostBodyUnknown')
			: t('field.liaison.lostBody', {
					age: formatAgeSince(t, new Date(Date.now() - downForMs)),
				})

	// `accessibilityRole="alert"` alone does not make TalkBack/VoiceOver announce
	// this banner appearing (confirmed by the ticket this closes: it was already here and
	// still didn't announce) — Android needs `accessibilityLiveRegion` below, iOS needs
	// the explicit announce this hook makes. `polite`: a lost Liaison is a standing
	// warning, not the one surface (`UnavailableBanner`) that cuts an ongoing action.
	useAnnounceOnAppear(`${t('field.liaison.lostTitle')}. ${body}`)

	return (
		<TouchableOpacity
			style={[styles.container, { top: topInset }]}
			onPress={onPress}
			// An `alert` first, like UnavailableBanner: it is a standing warning, and the
			// tap is a shortcut surfaced through the hint rather than its purpose.
			accessibilityRole="alert"
			accessibilityLiveRegion="polite"
			accessibilityHint={t('field.liaison.tapHint')}
			testID="liaison-banner"
		>
			<CloudOff size={20} color={colors.destructiveForeground} />
			<View style={styles.text}>
				<Text style={styles.title}>{t('field.liaison.lostTitle')}</Text>
				<Text style={styles.body}>{body}</Text>
			</View>
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	// `position: absolute` so this overlays whatever screen is currently
	// showing (Login, OperationPicker, or a MainTabs tab) rather than needing each of
	// them to reserve space for it in their own layout. `top` is set inline from the
	// `topInset` prop.
	container: {
		position: 'absolute',
		left: 0,
		right: 0,
		zIndex: 50,
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		backgroundColor: colors.dangerFill,
		borderBottomWidth: 1,
		borderBottomColor: colors.dangerFillEdge,
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[4],
	},
	text: { flex: 1, gap: 2 },
	title: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.bold,
		color: colors.destructiveForeground,
	},
	body: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.normal,
		color: colors.destructiveForeground,
	},
}))
