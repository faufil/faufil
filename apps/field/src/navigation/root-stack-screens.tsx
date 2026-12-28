import { createNativeStackNavigator } from '@react-navigation/native-stack'
import type { MutableRefObject } from 'react'

import type { EntryError } from '../lib/entry-error'
import type { RootScreen } from '../lib/root-screen'
import type { RootStackParamList } from '../navigation'
import { ForgotPasswordScreen } from '../screens/ForgotPasswordScreen'
import { JoinCreateAccountScreen } from '../screens/JoinCreateAccountScreen'
import { JoinOperationScreen } from '../screens/JoinOperationScreen'
import { type LoginCredentialsDraft, LoginScreen } from '../screens/LoginScreen'
import { MainTabs } from '../screens/MainTabs'
import { OperationPickerScreen } from '../screens/OperationPickerScreen'
import { ResetPasswordScreen } from '../screens/ResetPasswordScreen'

export const Stack = createNativeStackNavigator<RootStackParamList>()

// The two branches of RootNavigator's `session ? ... : ...` choice, pulled out
// so the navigator itself stays readable. Plain render functions, not components:
// react-navigation only accepts `Stack.Screen` (or fragments of them) as the direct
// children of `Stack.Navigator`, so these must be called inline, never mounted as
// `<SessionScreens />`.

export function renderSessionScreens({
	screen,
	joinLinkId,
	clearJoinLinkId,
	activeOperationId,
	hasAutoSelectedRef,
}: {
	screen: RootScreen
	joinLinkId: string | null
	clearJoinLinkId: () => void
	activeOperationId: string | null
	hasAutoSelectedRef: MutableRefObject<boolean>
}) {
	if (screen === 'join-operation' && joinLinkId) {
		return (
			<Stack.Screen name="JoinOperation">
				{() => <JoinOperationScreen joinLinkId={joinLinkId} onDone={clearJoinLinkId} />}
			</Stack.Screen>
		)
	}
	return (
		<>
			<Stack.Screen name="OperationPicker">
				{(props) => (
					<OperationPickerScreen
						{...props}
						hasAutoSelected={hasAutoSelectedRef.current}
						onAutoSelected={() => {
							hasAutoSelectedRef.current = true
						}}
					/>
				)}
			</Stack.Screen>
			<Stack.Screen
				name="Main"
				component={MainTabs}
				initialParams={
					screen === 'resume-tracking' && activeOperationId
						? { operationId: activeOperationId }
						: undefined
				}
			/>
		</>
	)
}

export function renderSignedOutScreens({
	screen,
	resetPasswordToken,
	clearResetPasswordToken,
	joinLinkId,
	clearJoinLinkId,
	magicLinkError,
	retryMagicLink,
	deepLinkError,
	sessionRevokedMessageVisible,
	signOutResidueCount,
	loginDraftRef,
}: {
	screen: RootScreen
	resetPasswordToken: string | null
	clearResetPasswordToken: () => void
	joinLinkId: string | null
	clearJoinLinkId: () => void
	magicLinkError: EntryError | null
	retryMagicLink: () => void
	deepLinkError: EntryError | null
	sessionRevokedMessageVisible: boolean
	signOutResidueCount: number | null
	loginDraftRef?: MutableRefObject<LoginCredentialsDraft>
}) {
	if (screen === 'reset-password' && resetPasswordToken) {
		return (
			<Stack.Screen name="ResetPassword">
				{(props) => (
					<ResetPasswordScreen
						{...props}
						token={resetPasswordToken}
						onDone={clearResetPasswordToken}
					/>
				)}
			</Stack.Screen>
		)
	}
	if (screen === 'join-create-account' && joinLinkId) {
		// A Join Link opened while logged out: create an account on the spot
		// (passwordless). Once the emailed magic link verifies, `session` becomes truthy
		// and renderSessionScreens hands off to JoinOperationScreen (the join id stays
		// pending across login).
		return (
			<Stack.Screen name="JoinCreateAccount">
				{() => (
					<JoinCreateAccountScreen
						joinLinkId={joinLinkId}
						magicLinkError={magicLinkError}
						onRetryMagicLink={retryMagicLink}
						// Releasing the pending link is what puts the login and
						// forgot-password screens back within reach; before this there was
						// no path out of this branch in any state.
						onAbandon={clearJoinLinkId}
					/>
				)}
			</Stack.Screen>
		)
	}
	return (
		<>
			<Stack.Screen name="Login">
				{(props) => (
					<LoginScreen
						{...props}
						magicLinkError={magicLinkError}
						onRetryMagicLink={retryMagicLink}
						deepLinkError={deepLinkError}
						sessionRevokedMessageVisible={sessionRevokedMessageVisible}
						signOutResidueCount={signOutResidueCount}
						loginDraftRef={loginDraftRef}
					/>
				)}
			</Stack.Screen>
			<Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
		</>
	)
}
