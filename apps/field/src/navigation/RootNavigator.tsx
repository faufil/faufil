import { useQueryClient } from '@tanstack/react-query'
import { type MutableRefObject, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, StyleSheet, View } from 'react-native'

import { LiaisonBanner } from '../components/LiaisonBanner'
import { SplashScreen } from '../components/SplashScreen'
import { useAppStateTelemetry } from '../hooks/useAppStateTelemetry'
import { useFieldSession } from '../hooks/useFieldSession'
import { useLiaisonBannerVisible, useLiaisonDurationMs, useLiaisonState } from '../hooks/useLiaison'
import { useMagicLinkDeepLink } from '../hooks/useMagicLinkDeepLink'
import { useOperationJoinLinkDeepLink } from '../hooks/useOperationJoinLinkDeepLink'
import { useResetPasswordDeepLink } from '../hooks/useResetPasswordDeepLink'
import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { useSentryIdentity } from '../hooks/useSentryIdentity'
import { useSessionRevocationWipe } from '../hooks/useSessionRevocationWipe'
import { useSignOutResidueMessage } from '../hooks/useSignOutResidueMessage'
import { SoloAnswerDelivery } from '../hooks/useSoloAnswerDelivery'
import { entryErrorMessageKey } from '../lib/entry-error'
import { useLiaisonShownOnMap } from '../lib/liaison-banner-placement'
import type { PendingJoinLink } from '../lib/pending-join-link'
import { retryLiaison } from '../lib/retry-liaison'
import { resolveRootScreen } from '../lib/root-screen'
import { AccountSwitchScreen } from '../screens/AccountSwitchScreen'
import type { LoginCredentialsDraft } from '../screens/LoginScreen'
import { ServerSwitchScreen } from '../screens/ServerSwitchScreen'
import { Stack, renderSessionScreens, renderSignedOutScreens } from './root-stack-screens'

// `inOperation` — whether the currently focused top-level route is `Main` — is tracked
// by AuthedProviders off `NavigationContainer`'s own `onStateChange`, and threaded down
// here rather than read locally: computing "is the root Stack currently on Main" from
// inside the component that also renders that Stack isn't something `useNavigationState`
// can answer (it reads the nearest *enclosing* navigator, and there is none above this
// one).
// Exported (only) for App.test.tsx: the regression it covers (a stale
// `activeOperationId` surviving a sign-out→sign-in cycle without an app restart) needs
// to drive `session` across a render, which nothing above this component has a reason
// to do. Re-exported from App.tsx so that test's `import { RootNavigator } from
// './App'` keeps working after this component left App.tsx.
export function RootNavigator({
	initialJoinLink,
	inOperation,
	initialActiveOperationId,
	loginDraftRef,
}: {
	initialJoinLink: PendingJoinLink | null
	inOperation: boolean
	// Amendment — read once at startup (App), before this tree's very
	// first render: the Operation this device is already tracking, or null. Only the
	// *initial* value (see the `activeOperationId` state below, which is what actually
	// decides where the app opens from here on).
	initialActiveOperationId: string | null
	// See LoginScreen's LoginCredentialsDraft comment. Optional: App.test.tsx
	// drives this component directly, with LoginScreen stubbed out, and has no reason
	// to provide one.
	loginDraftRef?: MutableRefObject<LoginCredentialsDraft>
}) {
	const queryClient = useQueryClient()
	const safeAreaTopInset = useSafeAreaTopInset()
	// Every session read goes through useFieldSession. `isPending` is
	// true only while nothing is known (no live answer, no cached session).
	const { session, isPending } = useFieldSession()
	// Review: `initialActiveOperationId` is frozen at cold start, so it lives
	// in local state from here on. Sign-out clears the persisted value but can't reach
	// this tree: without the effect below, a second account signing in without a
	// restart would inherit the first account's tracked Operation.
	const [activeOperationId, setActiveOperationId] = useState(initialActiveOperationId)
	// Sentry's user identity follows the session. No-op in dev.
	useSentryIdentity()
	// /Sentry FIELD-2 — an AppState breadcrumb + tag, to attribute background OOMs.
	useAppStateTelemetry()
	// /4 — mounted here so it catches a SESSION_REVOKED
	// regardless of which screen is on top (query-client.ts trips the store from any
	// query or mutation).
	const sessionRevocationWipe = useSessionRevocationWipe()
	// "annonce le résidu non drainé s'il y en a": reads the count useSignOut.ts
	// left behind the instant `session` here transitions from held to none.
	const signOutResidueCount = useSignOutResidueMessage(Boolean(session))
	const {
		verifying: verifyingMagicLink,
		error: magicLinkError,
		retry: retryMagicLink,
		accountSwitch,
	} = useMagicLinkDeepLink({ known: !isPending, signedIn: Boolean(session) })
	// `https://field.faufil.org/reset-password?token=...` (ForgotPasswordScreen's request,
	// opened later from the email). Handled the same way as magicLinkError above:
	// RootNavigator swaps screens reactively off hook state, no imperative
	// `navigation.navigate` call — see navigation.ts's ResetPassword route comment.
	const {
		token: resetPasswordToken,
		linkError: resetPasswordLinkError,
		clear: clearResetPasswordToken,
	} = useResetPasswordDeepLink()
	// The Operation Join Link (QR code/poster), same reactive swap as
	// resetPasswordToken above, but it can outlive a login: opened while logged out, it
	// stays pending through Login and resolves to JoinOperationScreen once signed in.
	// `serverSwitch`: the link names another server, ServerSwitchScreen asks first.
	const {
		joinLinkId,
		serverSwitch,
		linkError: joinLinkError,
		clear: clearJoinLinkId,
	} = useOperationJoinLinkDeepLink(initialJoinLink)
	// A malformed join-link or reset-password link never sets `joinLinkId`/
	// `resetPasswordToken`, so neither JoinOperationScreen nor ResetPasswordScreen
	// ever mounts for it; Login is the fallback screen every unauthenticated branch
	// below resolves to, so it's where this surfaces (same precedent as
	// `magicLinkError`, which is already shown there) — see the `session` branch
	// below for the logged-in case, which has no such fallback screen.
	// `magicLinkError` is folded in too: it's exported/BROWSABLE exactly like the
	// other two intents (see the PR's needs-fixes review), so it can arrive
	// mid-Operation just the same, and without this it was silently swallowed
	// (neither the logged-out banner nor this Alert covered it).
	const deepLinkError = joinLinkError ?? resetPasswordLinkError ?? magicLinkError
	const { t } = useTranslation()
	// The real threat: a phone tracking mid-Operation, in a pocket, receives the
	// malicious intent. Signed in, no screen falls back for a malformed link, so this is a
	// modal rather than a banner: it reaches the user without swapping out the live map.
	useEffect(() => {
		if (session && deepLinkError) Alert.alert(t(entryErrorMessageKey(deepLinkError)))
	}, [session, deepLinkError, t])
	// Whether OperationPickerScreen has already auto-selected the sole available
	// Operation this session, so it only redirects on its first mount after login, not
	// each time MainTabs' back button remounts it. Reset on logout.
	const hasAutoSelectedRef = useRef(false)
	if (!session) hasAutoSelectedRef.current = false

	// The message LoginScreen renders from `sessionRevocationWipe.wiped` must
	// not resurface for an unrelated, later sign-out: once a session goes live again,
	// its job is done.
	useEffect(() => {
		if (session) sessionRevocationWipe.clear()
	}, [session, sessionRevocationWipe.clear])

	// The counterpart to `hasAutoSelectedRef`'s own reset just above. A session
	// ending is exactly when stop-tracking.ts clears the persisted Operation this
	// state was seeded from, so drop it here too rather than carrying it, stale, into
	// whichever session comes next on this device.
	useEffect(() => {
		if (!session) setActiveOperationId(null)
	}, [session])

	// Elevated from MainTabs so the Login/OperationPicker screens show
	// it too. `inOperation` gates `useLiaisonDurationMs`'s ticking interval, so this does
	// not add a re-render source that ticks in the background.
	const liaison = useLiaisonState(inOperation)
	const liaisonDownForMs = useLiaisonDurationMs(liaison, inOperation)
	const liaisonBannerVisible = useLiaisonBannerVisible(liaison)
	// The Map tab shows it above the tab bar instead.
	const liaisonShownOnMap = useLiaisonShownOnMap()

	if (isPending || verifyingMagicLink) {
		return <SplashScreen />
	}

	// The arbitration itself is a pure function (src/lib/root-screen.ts) so it
	// can be tested without mounting a navigator; the JSX below just renders whatever
	// it names. `joinLinkId` used to outrank everything on the logged-out side, which
	// is how a pending link — valid or not — walled off sign-in and forgot-password.
	const screen = resolveRootScreen({
		hasSession: Boolean(session),
		joinLinkId,
		resetPasswordToken,
		activeOperationId,
	})

	// The root screen already resolved to resuming this device's tracked
	// Operation before OperationPicker ever mounted (`initialRouteName` below skips
	// straight to Main). Mark it "already selected" so that if the crew later
	// navigates back to the picker (Sortir de l'opération, or Android back once confirmed
	// in useOperationDeparture), mounting it fresh doesn't immediately re-trigger its
	// own auto-select effects and bounce straight back to Main.
	if (screen === 'resume-tracking') hasAutoSelectedRef.current = true

	return (
		<View style={styles.root}>
			<Stack.Navigator
				// A fresh navigator per signed-in user and on sign-out: its router keeps
				// the first mount's `initialRouteName` and falls back to it on every screen swap,
				// so a sign-in after resuming on Main reopened Main without an Operation. The same
				// once-per-mount read lets the Stack *open* on Main without a `replace` from
				// a mounted OperationPicker (which would flash the Operation list first).
				key={session ? `user:${session.user.id}` : 'signed-out'}
				screenOptions={{ headerShown: false }}
				initialRouteName={screen === 'resume-tracking' ? 'Main' : undefined}
			>
				{session
					? renderSessionScreens({
							screen,
							joinLinkId,
							clearJoinLinkId,
							activeOperationId,
							hasAutoSelectedRef,
						})
					: renderSignedOutScreens({
							screen,
							resetPasswordToken,
							clearResetPasswordToken,
							joinLinkId,
							clearJoinLinkId,
							magicLinkError,
							retryMagicLink,
							deepLinkError,
							sessionRevokedMessageVisible: sessionRevocationWipe.wiped,
							signOutResidueCount,
							loginDraftRef,
						})}
			</Stack.Navigator>
			{session && <SoloAnswerDelivery />}
			{serverSwitch && (
				<ServerSwitchScreen
					request={serverSwitch}
					hasSession={Boolean(session)}
					onCancel={clearJoinLinkId}
				/>
			)}
			{accountSwitch.pending && session && (
				<AccountSwitchScreen
					currentEmail={session.user.email ?? ''}
					accountSwitch={accountSwitch}
				/>
			)}
			{liaisonBannerVisible && !liaisonShownOnMap && (
				<LiaisonBanner
					downForMs={liaisonDownForMs}
					topInset={safeAreaTopInset}
					onPress={() => retryLiaison(queryClient)}
				/>
			)}
		</View>
	)
}

const styles = StyleSheet.create({
	root: { flex: 1 },
})
