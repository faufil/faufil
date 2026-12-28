import { thrownAsTransportFailure } from '@faufil/domain'
import { type MutableRefObject, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, ScrollView, TouchableOpacity, View } from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { FaufilLogo, WORDMARK_SUBTITLE } from '../components/FaufilLogo'
import { LanguagePicker } from '../components/LanguagePicker'
import { LoginFooter } from '../components/LoginFooter'
import { ServerBadge } from '../components/ServerBadge'
import { Text, TextInput } from '../components/Text'
import { HelpBrowser } from '../components/help/HelpBrowser'
import { useAuthErrorMessage } from '../hooks/useAuthErrorMessage'
import { useBackPress } from '../hooks/useBackPress'
import { useLiaisonState } from '../hooks/useLiaison'
import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { useAuthClient } from '../lib/auth-client'
import { EMAIL_INPUT_PROPS } from '../lib/email-input'
import { type EntryError, entryErrorMessageKey, offersRetry } from '../lib/entry-error'
import {
	setMagicLinkTwoFactorPending,
	useMagicLinkTwoFactorPending,
} from '../lib/magic-link-two-factor'
import { spacing, useTheme } from '../theme'
import { MagicLinkForm } from './MagicLinkForm'
import { TwoFactorStep } from './TwoFactorStep'
import { useLoginStyles } from './login-styles'

interface Props {
	navigation: {
		navigate: (screen: 'ForgotPassword', params: { email: string }) => void
	}
	// Set by RootNavigator when useMagicLinkDeepLink's verify call failed (expired or
	// already-used token). The classified failure, not a flat string.
	magicLinkError?: EntryError | null
	// `useMagicLinkDeepLink().retry`, offered below `magicLinkError` when
	// `offersRetry` allows it (a `transport` failure only, so a retry is safe).
	onRetryMagicLink?: () => void
	// A join-link or reset-password deep link that matched its scheme but did
	// not decode. Distinct from `magicLinkError`, which follows a `verify` call.
	deepLinkError?: EntryError | null
	// /4 — set once useSessionRevocationWipe has wiped the device
	// after a `SESSION_REVOKED`: a bare re-login would not say why, nor that data is gone.
	sessionRevokedMessageVisible?: boolean
	// From useSignOutResidueMessage: how many outbox entries an explicit sign-out
	// could not drain before wiping. Empty when none just happened or it drained clean.
	signOutResidueCount?: number | null
	// See LoginCredentialsDraft. Optional: without one, PasswordForm falls back
	// to a ref of its own.
	loginDraftRef?: MutableRefObject<LoginCredentialsDraft>
}

type LoginMode = 'password' | 'magicLink'

// A plain ref, not lifted `useState`, so a keystroke here never re-renders
// anything above PasswordForm (App.tsx's own background rerender-cost concern, same
// class of issue). `App` (the one component that outlives a server-profile switch —
// see its own `key={profileVersion}` comment) owns one instance of this and threads it
// down; PasswordForm both seeds its local state from it and writes every keystroke
// back, so a switch that remounts everything below `App` can restore it verbatim
// instead of a blank form.
export interface LoginCredentialsDraft {
	email: string
	password: string
	magicLinkSentAt?: number // The 60 s cooldown outlives a tab switch
}

// Segmented Mot-de-passe/Lien-magique selector, mirroring App PC's `<Tabs>`
// (login-page.tsx, same shared i18n keys). Only the active mode's fields render below.
function ModeToggle({ mode, onChange }: { mode: LoginMode; onChange: (mode: LoginMode) => void }) {
	const styles = useLoginStyles()
	const { t } = useTranslation()
	return (
		<View style={styles.modeToggle} accessibilityRole="tablist">
			<TouchableOpacity
				style={[styles.modeSegment, mode === 'password' && styles.modeSegmentActive]}
				onPress={() => onChange('password')}
				accessibilityRole="tab"
				accessibilityState={{ selected: mode === 'password' }}
				accessibilityLabel={t('auth.passwordTab')}
			>
				<Text style={[styles.modeSegmentText, mode === 'password' && styles.modeSegmentTextActive]}>
					{t('auth.passwordTab')}
				</Text>
			</TouchableOpacity>
			<TouchableOpacity
				style={[styles.modeSegment, mode === 'magicLink' && styles.modeSegmentActive]}
				onPress={() => onChange('magicLink')}
				accessibilityRole="tab"
				accessibilityState={{ selected: mode === 'magicLink' }}
				accessibilityLabel={t('auth.magicLinkTab')}
			>
				<Text
					style={[styles.modeSegmentText, mode === 'magicLink' && styles.modeSegmentTextActive]}
				>
					{t('auth.magicLinkTab')}
				</Text>
			</TouchableOpacity>
		</View>
	)
}

// No manual navigation on success: `RootNavigator` switches stacks once `useSession()`
// picks up the session. `navigation.replace('OperationPicker')` here raced that re-render
// ("action not handled by any navigator": the target isn't mounted yet).
function PasswordForm({
	onTwoFactorRequired,
	onForgotPassword,
	disabled,
	draftRef,
}: {
	onTwoFactorRequired: () => void
	// Carries whatever's already in this form's own email field along,
	// so ForgotPasswordScreen doesn't ask the user to retype it.
	onForgotPassword: (email: string) => void
	// Set by LoginScreen while offline: signing in needs the server
	// by nature, so the button says so up front rather than failing after a tap.
	disabled: boolean
	// See LoginCredentialsDraft's own comment.
	draftRef: MutableRefObject<LoginCredentialsDraft>
}) {
	const styles = useLoginStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const authClient = useAuthClient()
	const authErrorMessage = useAuthErrorMessage()
	const [email, setEmail] = useState(draftRef.current.email)
	const [password, setPassword] = useState(draftRef.current.password)
	const [submitting, setSubmitting] = useState(false)
	const [error, setError] = useState<string | null>(null)

	function handleEmailChange(value: string) {
		setEmail(value)
		draftRef.current.email = value
	}

	function handlePasswordChange(value: string) {
		setPassword(value)
		draftRef.current.password = value
	}

	async function handleSubmit() {
		setSubmitting(true)
		setError(null)
		// The auth client resolves `{ data, error }` for anything it got a
		// response to; a rejection escaping it means the request never completed at
		// all, which is a transport failure by definition.
		const result = await authClient.signIn
			.email({ email, password })
			.catch((thrown: unknown) => ({ data: null, error: thrownAsTransportFailure(thrown) }))
		setSubmitting(false)
		if (result.error) {
			// "wrong password" and "nothing answered at that address" used to
			// read identically, which is how a scheme mismatch (an HTTPS local API
			// behind an `http://` profile) presented as bad credentials. A transport
			// failure never reaches the server, so it has no HTTP status; naming the
			// server the app actually tried is what makes it actionable.
			setError(authErrorMessage(result.error, 'auth.invalidCredentials'))
			return
		}
		if (result.data && 'twoFactorRedirect' in result.data) {
			// Deliberately not cleared here — the crew hasn't finished signing in yet,
			// and stepping back from the code screen should still find what they typed.
			onTwoFactorRequired()
			return
		}
		// Credentials fully consumed by a completed sign-in: don't let them
		// linger for the next time this device lands back on Login (sign-out, a
		// different account signing in).
		draftRef.current = { email: '', password: '' }
	}

	return (
		<>
			<TextInput
				style={styles.input}
				placeholder={t('auth.email')}
				placeholderTextColor={colors.mutedForeground}
				accessibilityLabel={t('auth.email')}
				{...EMAIL_INPUT_PROPS}
				value={email}
				onChangeText={handleEmailChange}
			/>
			<TextInput
				style={styles.input}
				placeholder={t('auth.password')}
				placeholderTextColor={colors.mutedForeground}
				accessibilityLabel={t('auth.password')}
				secureTextEntry
				value={password}
				onChangeText={handlePasswordChange}
			/>
			{error ? <Text style={styles.error}>{error}</Text> : null}
			<TouchableOpacity
				style={[
					styles.button,
					// The muted `buttonDisabled` background only stands in for a label
					// that's actually showing; while submitting the label cedes to the spinner
					// (below), so leave the primary background untouched rather than layering
					// a background swap under a swap that already communicates the state.
					!submitting && (!email || !password || disabled) && styles.buttonDisabled,
				]}
				onPress={handleSubmit}
				disabled={submitting || !email || !password || disabled}
				accessibilityRole="button"
				accessibilityLabel={t('auth.submit')}
			>
				{submitting ? (
					<ActivityIndicator color={colors.primaryForeground} />
				) : (
					<Text style={styles.buttonText}>{t('auth.submit')}</Text>
				)}
			</TouchableOpacity>
			<TouchableOpacity
				style={styles.linkTarget}
				onPress={() => onForgotPassword(email)}
				accessibilityRole="button"
				accessibilityLabel={t('auth.forgotPassword')}
			>
				<Text style={styles.forgotPasswordLink}>{t('auth.forgotPassword')}</Text>
			</TouchableOpacity>
		</>
	)
}

export function LoginScreen({
	navigation,
	magicLinkError,
	onRetryMagicLink,
	deepLinkError,
	sessionRevokedMessageVisible,
	signOutResidueCount,
	loginDraftRef,
}: Props) {
	const styles = useLoginStyles()
	const { t } = useTranslation()
	const safeAreaTopInset = useSafeAreaTopInset()
	const [step, setStep] = useState<'credentials' | 'twoFactor'>('credentials')
	const [mode, setMode] = useState<LoginMode>('password')
	// A magic link for an account with 2FA lands here on the code step too.
	const magicLinkCodeStep = useMagicLinkTwoFactorPending()
	const codeStep = step === 'twoFactor' || magicLinkCodeStep
	useBackPress(codeStep, () => {
		setStep('credentials')
		setMagicLinkTwoFactorPending(false)
	})
	// Falls back to a ref of its own when no caller-owned one was threaded in:
	// App.tsx's is the one that outlives a server-profile switch; tests need not pass one.
	const localDraftRef = useRef<LoginCredentialsDraft>({ email: '', password: '' })
	const draftRef = loginDraftRef ?? localDraftRef
	// Signing in, verifying a magic link, joining an Operation and
	// switching server all need the server by nature; this screen is the one place they
	// all funnel through, so saying so once here (before a tap, not after a failed
	// attempt) covers every one of them. `false`: LoginScreen is always pre-Operation.
	const liaison = useLiaisonState(false)
	const offline = liaison.status === 'lost'
	const [helpOpen, setHelpOpen] = useState(false) // No account, no network needed
	if (helpOpen) return <HelpBrowser origin="login" onClose={() => setHelpOpen(false)} />
	return (
		// The card previously sat in a plain View: a keyboard open plus an
		// error message (which pushes the card taller) could put "Mot de passe
		// oublié ?" under the keyboard with no way to reach it short of dismissing
		// it by hand. KeyboardAvoidingView + a scrollable body lifts the visible
		// area above the keyboard, and the ScrollView lets whatever still doesn't
		// fit be reached by hand.
		// `react-native-keyboard-controller`'s own `KeyboardAvoidingView`:
		// it reads native insets instead of window geometry, so it keeps working under
		// edge-to-edge. `padding` on both platforms.
		<KeyboardAvoidingView style={styles.container} behavior="padding">
			<ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
				<View style={[styles.banner, { paddingTop: safeAreaTopInset + spacing[6] }]}>
					<View style={styles.languagePickerSlot}>
						<LanguagePicker variant="onPrimary" />
					</View>
					<FaufilLogo variant="onPrimary" />
					<Text style={styles.tagline}>{WORDMARK_SUBTITLE}</Text>
				</View>
				<View style={styles.formCard}>
					<ServerBadge />
					{/* Said before submission, not discovered after a failed
					    attempt: signing in needs the server by nature. */}
					{offline ? (
						<Text style={styles.offlineNotice}>{t('auth.offlineCannotSignIn')}</Text>
					) : null}
					{sessionRevokedMessageVisible ? (
						<Text style={styles.error}>{t('auth.sessionRevokedMessage')}</Text>
					) : null}
					{signOutResidueCount ? (
						<Text style={styles.error}>
							{t('auth.signOutResidueMessage', { count: signOutResidueCount })}
						</Text>
					) : null}
					{magicLinkError ? (
						<>
							<Text style={styles.error}>{t(entryErrorMessageKey(magicLinkError))}</Text>
							{/* A timed-out verification (offline) is the one magicLinkError
							    family worth retrying: nothing is known to have reached the server. */}
							{offersRetry(magicLinkError) ? (
								<TouchableOpacity
									style={styles.linkTarget}
									onPress={onRetryMagicLink}
									accessibilityRole="button"
									accessibilityLabel={t('field.entryError.retry')}
								>
									<Text style={styles.forgotPasswordLink}>{t('field.entryError.retry')}</Text>
								</TouchableOpacity>
							) : null}
						</>
					) : deepLinkError ? (
						<Text style={styles.error}>{t(entryErrorMessageKey(deepLinkError))}</Text>
					) : null}
					{!codeStep ? (
						<>
							<ModeToggle mode={mode} onChange={setMode} />
							{mode === 'password' ? (
								<PasswordForm
									onTwoFactorRequired={() => setStep('twoFactor')}
									onForgotPassword={(email) => navigation.navigate('ForgotPassword', { email })}
									disabled={offline}
									draftRef={draftRef}
								/>
							) : (
								<MagicLinkForm disabled={offline} draftRef={draftRef} />
							)}
						</>
					) : (
						<TwoFactorStep onCancel={() => setStep('credentials')} />
					)}
					{/* On every step (server, email, password, 2FA), inside
					    the card's ScrollView/KeyboardAvoidingView: never under the keyboard. */}
					<TouchableOpacity
						style={styles.linkTarget}
						onPress={() => setHelpOpen(true)}
						accessibilityRole="button"
						accessibilityLabel={t('auth.needHelp')}
					>
						<Text style={styles.needHelpLinkText}>{t('auth.needHelp')}</Text>
					</TouchableOpacity>
				</View>
				<LoginFooter />
			</ScrollView>
		</KeyboardAvoidingView>
	)
}
