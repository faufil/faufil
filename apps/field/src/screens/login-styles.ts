import { MIN_TOUCH_TARGET } from '../lib/touch-target'
import { fontFamily, fontSize, radius, shadow, spacing, themedStyles } from '../theme'

// Shared by LoginScreen and TwoFactorChallengeForm (split out of LoginScreen).
export const useLoginStyles = themedStyles((colors) => ({
	container: { flex: 1, backgroundColor: colors.background },
	// `flexGrow: 1` (not `flex: 1`) so the content still fills/centers the
	// screen when it's shorter than the viewport, but is free to grow past it and
	// become scrollable once the keyboard plus an error message push it taller —
	// a plain `flex: 1` would clip instead of scroll.
	scrollContent: { flexGrow: 1 },
	banner: {
		backgroundColor: colors.brandSurface,
		alignItems: 'center',
		paddingBottom: spacing[10],
		paddingHorizontal: spacing[4],
		gap: spacing[1],
	},
	languagePickerSlot: {
		alignSelf: 'flex-end',
		marginBottom: spacing[2],
	},
	tagline: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.medium,
		color: colors.onBrand,
	},
	formCard: {
		marginTop: -spacing[6],
		marginHorizontal: spacing[4],
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		padding: spacing[5],
		gap: spacing[3],
		...shadow.md,
	},
	input: {
		borderWidth: 1,
		// `colors.border` (warm[200]) measures 1.40:1 on `background`, well
		// under WCAG 1.4.11's 3:1 for a meaningful component boundary; an input field's
		// border is exactly that (it delimits where text entry happens, not decoration),
		// so this one gets warm[400] (3.38:1) while purely decorative borders elsewhere
		// keep `colors.border` unchanged pending an on-device daylight check
		// before a broader sweep.
		borderColor: colors.inputBorder,
		borderRadius: radius.md,
		padding: spacing[3],
		fontSize: fontSize.base,
		color: colors.foreground,
		backgroundColor: colors.background,
	},
	button: {
		backgroundColor: colors.primary,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		alignItems: 'center',
		marginTop: spacing[2],
	},
	// Warm[300] measured at 2.00:1 under the white `primaryForeground` label
	// this sits behind whenever the button is disabled-but-showing-text (not
	// submitting); warm[500] (5.54:1, see packages/design-tokens's contrast.test.ts)
	// is the least change that clears WCAG AA's 4.5:1 floor.
	buttonDisabled: { backgroundColor: colors.disabledFill },
	buttonText: {
		color: colors.primaryForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	buttonSecondary: {
		borderWidth: 1,
		borderColor: colors.primary,
		borderRadius: radius.md,
		padding: spacing[4] - 3,
		alignItems: 'center',
	},
	// MagicLinkForm while it can't send: grey label on grey (mutedForeground on
	// muted, 4.5:1 in both themes). Green on warm[300] measured 2.85:1.
	buttonDisabledOnSecondary: { backgroundColor: colors.muted, borderColor: colors.inputBorder },
	buttonSecondaryText: {
		color: colors.primary,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	buttonSecondaryTextDisabled: { color: colors.mutedForeground },
	magicLinkSent: {
		color: colors.mutedForeground,
		textAlign: 'center',
		fontSize: fontSize.sm,
		marginTop: spacing[2],
	},
	error: { color: colors.dangerText, textAlign: 'center', fontSize: fontSize.sm },
	// A statement, not a failure: distinct from `error` (deep red, reactive to a
	// failed attempt) so "you can't do this yet" doesn't read as "something went wrong".
	offlineNotice: {
		color: colors.warningStrong,
		backgroundColor: colors.warningSurface,
		borderRadius: radius.md,
		padding: spacing[2],
		textAlign: 'center',
		fontSize: fontSize.sm,
	},
	hint: { color: colors.mutedForeground, fontSize: fontSize.sm },
	toggleLink: {
		color: colors.mutedForeground,
		fontSize: fontSize.sm,
		textDecorationLine: 'underline',
	},
	forgotPasswordLink: {
		color: colors.mutedForeground,
		fontSize: fontSize.sm,
		textDecorationLine: 'underline',
		textAlign: 'center',
		marginTop: spacing[1],
	},
	// A text link reaches the platform's touch floor, not just its text.
	linkTarget: {
		minHeight: MIN_TOUCH_TARGET,
		alignItems: 'center',
		justifyContent: 'center',
	},
	needHelpLinkText: {
		color: colors.mutedForeground,
		fontSize: fontSize.sm,
		textDecorationLine: 'underline',
	},
	// Segmented Mot-de-passe/Lien-magique selector.
	modeToggle: {
		flexDirection: 'row',
		backgroundColor: colors.background,
		borderRadius: radius.md,
		padding: 2,
		gap: 2,
	},
	modeSegment: {
		flex: 1,
		paddingVertical: spacing[2],
		borderRadius: radius.sm,
		alignItems: 'center',
	},
	modeSegmentActive: {
		backgroundColor: colors.card,
		...shadow.sm,
	},
	modeSegmentText: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.semibold,
		color: colors.mutedForeground,
	},
	modeSegmentTextActive: { color: colors.foreground },
}))
