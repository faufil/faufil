import { ScrollView, TouchableOpacity, View } from 'react-native'
import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { fontFamily, fontSize, radius, shadow, spacing, themedStyles } from '../theme'
import { FaufilLogo } from './FaufilLogo'
import { Text } from './Text'

interface Props {
	title: string
	body: string
	continueLabel: string
	onContinue: () => void
	// Omitted for the position disclosure: it's the mandatory one-time gate before the
	// app ever asks the OS for location at all (it stays blocking by design),
	// so a "later" there would only loop back to this same screen — not a real
	// alternative. Present for notifications.
	laterLabel?: string
	onLater?: () => void
}

// The shared shell behind every pre-permission explanation screen (position
// today, notifications as of this ticket, and whatever the maintainer story asks for
// next), replacing LocationDisclosureScreen's own bespoke, off-brand styles (grey
// background, black button, no logo) with the same banner+card shell every entry screen
// already uses (LoginScreen, JoinCreateAccountScreen) — so a tester can tell this is
// Faufil asking, not a system screen or a counterfeit page.
export function DisclosureScreen({
	title,
	body,
	continueLabel,
	onContinue,
	laterLabel,
	onLater,
}: Props) {
	const styles = useStyles()
	const safeAreaTopInset = useSafeAreaTopInset()

	return (
		<View style={styles.container}>
			{/* flexGrow (not flex) content: the banner+card layout keeps filling
			    the screen unchanged while it fits, and only becomes scrollable once a
			    large accessibility font scale grows the card past the viewport — the
			    "J'ai compris, continuer" button must never fall off-screen with no way
			    to reach it. */}
			<ScrollView contentContainerStyle={styles.scrollContent}>
				<View style={[styles.banner, { paddingTop: safeAreaTopInset + spacing[6] }]}>
					<FaufilLogo variant="onPrimary" />
				</View>
				<View style={styles.card}>
					<Text style={styles.title}>{title}</Text>
					<Text style={styles.body}>{body}</Text>
					<TouchableOpacity
						style={styles.button}
						onPress={onContinue}
						accessibilityRole="button"
						accessibilityLabel={continueLabel}
					>
						<Text style={styles.buttonText}>{continueLabel}</Text>
					</TouchableOpacity>
					{onLater ? (
						<TouchableOpacity
							onPress={onLater}
							accessibilityRole="button"
							accessibilityLabel={laterLabel}
						>
							<Text style={styles.laterLink}>{laterLabel}</Text>
						</TouchableOpacity>
					) : null}
				</View>
			</ScrollView>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	container: { flex: 1, backgroundColor: colors.background },
	// flexGrow, not flex: lets the content grow taller than the viewport
	// (and scroll) instead of clipping, while still stretching to fill it when
	// shorter, matching the pre-ScrollView layout at default font scale.
	scrollContent: { flexGrow: 1 },
	banner: {
		backgroundColor: colors.brandSurface,
		alignItems: 'center',
		paddingBottom: spacing[10],
		paddingHorizontal: spacing[4],
	},
	card: {
		marginTop: -spacing[6],
		marginHorizontal: spacing[4],
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		padding: spacing[5],
		gap: spacing[3],
		...shadow.md,
	},
	title: {
		fontSize: fontSize.xl,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
		textAlign: 'center',
	},
	body: {
		fontSize: fontSize.base,
		color: colors.mutedForeground,
		textAlign: 'center',
	},
	button: {
		backgroundColor: colors.primary,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		alignItems: 'center',
		marginTop: spacing[2],
	},
	buttonText: {
		color: colors.primaryForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	laterLink: {
		color: colors.mutedForeground,
		fontSize: fontSize.sm,
		textDecorationLine: 'underline',
		textAlign: 'center',
		marginTop: spacing[2],
	},
}))
