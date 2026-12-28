import { RESET_PASSWORD_UNIVERSAL_LINK, thrownAsTransportFailure } from '@faufil/domain'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, ScrollView, TouchableOpacity, View } from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { Text, TextInput } from '../components/Text'

import { FaufilLogo, WORDMARK_SUBTITLE } from '../components/FaufilLogo'
import { LanguagePicker } from '../components/LanguagePicker'
import { useAuthErrorMessage } from '../hooks/useAuthErrorMessage'
import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { useAuthClient } from '../lib/auth-client'
import { EMAIL_INPUT_PROPS } from '../lib/email-input'
import { MIN_TOUCH_TARGET } from '../lib/touch-target'
import { fontFamily, fontSize, radius, shadow, spacing, themedStyles, useTheme } from '../theme'

interface Props {
	navigation: { goBack: () => void }
	// LoginScreen passes along whatever the user already typed in its own
	// email field (navigation.ts's `ForgotPassword: { email?: string } | undefined`),
	// so this screen doesn't ask them to retype an address they just entered.
	route?: { params?: { email?: string } }
}

// email-collection step of the forgot-password flow, reached from
// LoginScreen's "Mot de passe oublié ?" link (password mode only). Reuses
// Better Auth's `requestPasswordReset` client call (apps/command/src/pages/
// login-page.tsx's ForgotPasswordForm does the same on the web side) rather
// than reimplementing the request — the only App-Terrain-specific bit is
// `redirectTo`, App Terrain's verified https address: the
// server emails that address with the token, and only this app opens it.
//
// The confirmation recalls the address, suggests spam, and offers a resend:
// `handleSubmit` repeats the request, `RESEND_COOLDOWN_MS` throttles the button.
const RESEND_COOLDOWN_MS = 30_000

export function ForgotPasswordScreen({ navigation, route }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const safeAreaTopInset = useSafeAreaTopInset()
	const authClient = useAuthClient()
	const authErrorMessage = useAuthErrorMessage()
	const [email, setEmail] = useState(route?.params?.email ?? '')
	const [submitting, setSubmitting] = useState(false)
	const [sent, setSent] = useState(false)
	const [resendCooldownActive, setResendCooldownActive] = useState(false)
	const [error, setError] = useState<string | null>(null)

	useEffect(() => {
		if (!resendCooldownActive) return
		const timer = setTimeout(() => setResendCooldownActive(false), RESEND_COOLDOWN_MS)
		return () => clearTimeout(timer)
	}, [resendCooldownActive])

	// Same transport-failure handling as LoginScreen's PasswordForm and
	// MagicLinkForm: `authClient.requestPasswordReset` can reject outright (offline,
	// timed out via `auth-client.ts`'s `createTimeoutFetch`), rather than resolve with
	// an `error` field. This handler doubles as the resend affordance, so leaving it
	// unguarded means the one recovery path this screen adds ("the email got lost")
	// has no recovery of its own when the retry itself can't reach the server.
	async function handleSubmit() {
		setSubmitting(true)
		setError(null)
		const result = await authClient
			.requestPasswordReset({ email, redirectTo: RESET_PASSWORD_UNIVERSAL_LINK })
			.catch((thrown: unknown) => ({ data: null, error: thrownAsTransportFailure(thrown) }))
		setSubmitting(false)
		if (result.error) {
			setError(authErrorMessage(result.error, 'auth.requestFailed'))
			return
		}
		setSent(true)
		setResendCooldownActive(true)
	}

	return (
		// Same banner (FaufilLogo, language picker, "Terrain" tagline)
		// as LoginScreen/JoinCreateAccountScreen, so this screen stays visually
		// continuous with the one the user just came from rather than looking
		// like a different, unbranded app at the most anxious step of the flow.
		// Same KeyboardAvoidingView + ScrollView wrap as LoginScreen:
		// this screen carries the same tall banner, and grows taller still once
		// sent (address reminder, spam nudge, resend button, cooldown hint) — a
		// keyboard open could otherwise put "Retour à la connexion" out of reach.
		// Same `react-native-keyboard-controller` swap as
		// LoginScreen, same reasoning: `padding` on both platforms now.
		<KeyboardAvoidingView style={styles.container} behavior="padding">
			<ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
				<View style={[styles.banner, { paddingTop: safeAreaTopInset + spacing[6] }]}>
					<View style={styles.languagePickerSlot}>
						<LanguagePicker variant="onPrimary" />
					</View>
					<FaufilLogo variant="onPrimary" />
					<Text style={styles.tagline}>{WORDMARK_SUBTITLE}</Text>
				</View>
				<View style={styles.card}>
					<Text style={styles.title}>{t('auth.forgotPassword')}</Text>
					{sent ? (
						<>
							<Text style={styles.sent}>{t('auth.forgotPasswordSent')}</Text>
							<Text style={styles.sent}>{t('auth.forgotPasswordSentToAddress', { email })}</Text>
							<Text style={styles.sent}>{t('auth.forgotPasswordCheckSpam')}</Text>
							<TouchableOpacity
								style={[
									styles.buttonSecondary,
									// Muted only while its label shows (cooldown), as in MagicLinkForm.
									!submitting && resendCooldownActive && styles.buttonDisabledOnSecondary,
								]}
								onPress={handleSubmit}
								disabled={submitting || resendCooldownActive}
								accessibilityRole="button"
								accessibilityLabel={t('auth.forgotPasswordResend')}
							>
								{submitting ? (
									<ActivityIndicator color={colors.primary} />
								) : (
									<Text
										style={[
											styles.buttonSecondaryText,
											resendCooldownActive && styles.buttonSecondaryTextDisabled,
										]}
									>
										{t('auth.forgotPasswordResend')}
									</Text>
								)}
							</TouchableOpacity>
							{resendCooldownActive ? (
								<Text style={styles.hint}>{t('auth.forgotPasswordResendCooldown')}</Text>
							) : null}
						</>
					) : (
						<>
							<TextInput
								style={styles.input}
								placeholder={t('auth.email')}
								placeholderTextColor={colors.mutedForeground}
								accessibilityLabel={t('auth.email')}
								{...EMAIL_INPUT_PROPS}
								value={email}
								onChangeText={setEmail}
							/>
							<TouchableOpacity
								style={[styles.button, !submitting && !email && styles.buttonDisabled]}
								onPress={handleSubmit}
								disabled={submitting || !email}
								accessibilityRole="button"
								accessibilityLabel={t('auth.forgotPasswordSubmit')}
							>
								{submitting ? (
									<ActivityIndicator color={colors.primaryForeground} />
								) : (
									<Text style={styles.buttonText}>{t('auth.forgotPasswordSubmit')}</Text>
								)}
							</TouchableOpacity>
						</>
					)}
					{error ? <Text style={styles.error}>{error}</Text> : null}
					<TouchableOpacity
						style={styles.linkTarget}
						onPress={navigation.goBack}
						accessibilityRole="button"
						accessibilityLabel={t('auth.backToLogin')}
					>
						<Text style={styles.backLink}>{t('auth.backToLogin')}</Text>
					</TouchableOpacity>
				</View>
			</ScrollView>
		</KeyboardAvoidingView>
	)
}

const useStyles = themedStyles((colors) => ({
	container: { flex: 1, backgroundColor: colors.background },
	// `flexGrow: 1` (not `flex: 1`), as LoginScreen: fills the screen, and
	// still scrolls once the keyboard and the confirmation push it taller.
	scrollContent: { flexGrow: 1 },
	// Same banner/formCard split as LoginScreen/JoinCreateAccountScreen:
	// the card overlaps the banner's bottom edge by `-spacing[6]`.
	banner: {
		backgroundColor: colors.brandSurface,
		alignItems: 'center',
		paddingBottom: spacing[10],
		paddingHorizontal: spacing[4],
		gap: spacing[1],
	},
	languagePickerSlot: { alignSelf: 'flex-end', marginBottom: spacing[2] },
	tagline: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.medium,
		color: colors.onBrand,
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
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	input: {
		borderWidth: 1,
		// Meaningful boundary (input field), bumped to warm[400] for its 3:1
		// WCAG 1.4.11 contrast; see LoginScreen's `input` style for the full rationale.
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
	},
	buttonDisabled: { backgroundColor: colors.disabledFill },
	buttonText: {
		color: colors.primaryForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	// Same secondary-button treatment as LoginScreen's MagicLinkForm.
	buttonSecondary: {
		borderWidth: 1,
		borderColor: colors.primary,
		borderRadius: radius.md,
		padding: spacing[4] - 3,
		alignItems: 'center',
	},
	// Grey on grey while it can't send, as in MagicLinkForm (login-styles).
	buttonDisabledOnSecondary: { backgroundColor: colors.muted, borderColor: colors.inputBorder },
	buttonSecondaryTextDisabled: { color: colors.mutedForeground },
	linkTarget: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
	buttonSecondaryText: {
		color: colors.primary,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	hint: { color: colors.mutedForeground, fontSize: fontSize.sm },
	sent: { color: colors.mutedForeground, fontSize: fontSize.sm },
	error: { color: colors.dangerText, textAlign: 'center', fontSize: fontSize.sm },
	backLink: {
		color: colors.mutedForeground,
		fontSize: fontSize.sm,
		textDecorationLine: 'underline',
		textAlign: 'center',
	},
}))
