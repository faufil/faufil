import { NavigationContainer } from '@react-navigation/native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'

import { RootNavigator } from './App'

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)
jest.mock('./src/hooks/useSafeAreaTopInset', () => ({ useSafeAreaTopInset: () => 0 }))

// A plain JS stand-in for native-stack's `createNativeStackNavigator`. The real
// one keeps its mounted route across most renders but resets to `initialRouteName`
// whenever the *set* of `Stack.Screen` children changes (see RootNavigator's comment on
// `initialRouteName`): that is what makes the auth swap between the logged-out and
// logged-in screen groups redrive off `initialRouteName` again. This suite depends on
// that reset, so the mock reproduces it rather than a real native-stack instance, which
// needs react-native-screens wired in under Jest for no benefit here.
jest.mock('@react-navigation/native-stack', () => {
	const { Children, Fragment, createElement, useState } = require('react')
	// `Stack.Navigator` receives a single child here (a ternary's result), which is
	// either one `Stack.Screen` or a `<>...</>` wrapping several. `Children.toArray`
	// does not itself unwrap a Fragment into its own children, so this does.
	function flattenScreens(node: unknown): unknown[] {
		if (node === null || node === undefined || node === false) return []
		if (Array.isArray(node)) return node.flatMap(flattenScreens)
		const element = node as { type?: unknown; props?: { children?: unknown } }
		if (element.type === Fragment) return flattenScreens(element.props?.children)
		return [node]
	}
	function Navigator({
		initialRouteName,
		children,
	}: {
		initialRouteName?: string
		children?: unknown
	}) {
		const items = flattenScreens(children).filter(Boolean) as Array<{
			props: {
				name: string
				children?: (props: unknown) => unknown
				component?: (props: unknown) => unknown
				initialParams?: unknown
			}
		}>
		const names = items.map((item) => item.props.name).join('|')
		const [state, setState] = useState({ names, routeName: initialRouteName })
		if (state.names !== names) {
			setState({ names, routeName: initialRouteName })
		}
		const active =
			items.find((item) => item.props.name === (state.routeName ?? initialRouteName)) ?? items[0]
		if (!active) return null
		if (typeof active.props.children === 'function') return active.props.children({})
		if (active.props.component) return createElement(active.props.component, active.props.initialParams ?? {})
		return null
	}
	function Screen() {
		return null
	}
	return { createNativeStackNavigator: () => ({ Navigator, Screen }) }
})

let mockSession: { user: { id: string; name: string } } | null = null
jest.mock('./src/hooks/useFieldSession', () => ({
	useFieldSession: () => ({ session: mockSession, source: 'live', isPending: false }),
}))

jest.mock('./src/hooks/useSentryIdentity', () => ({ useSentryIdentity: () => undefined }))
jest.mock('./src/hooks/useSoloAnswerDelivery', () => ({ SoloAnswerDelivery: () => null }))
jest.mock('./src/hooks/useAppStateTelemetry', () => ({ useAppStateTelemetry: () => undefined }))
jest.mock('./src/hooks/useSessionRevocationWipe', () => ({
	useSessionRevocationWipe: () => ({ wiped: false, clear: jest.fn() }),
}))
jest.mock('./src/hooks/useSignOutResidueMessage', () => ({
	useSignOutResidueMessage: () => null,
}))
jest.mock('./src/hooks/useMagicLinkDeepLink', () => ({
	useMagicLinkDeepLink: () => ({ verifying: false, error: null, accountSwitch: { pending: false } }),
}))
jest.mock('./src/hooks/useResetPasswordDeepLink', () => ({
	useResetPasswordDeepLink: () => ({ token: null, clear: jest.fn() }),
}))
jest.mock('./src/hooks/useOperationJoinLinkDeepLink', () => ({
	useOperationJoinLinkDeepLink: () => ({ joinLinkId: null, clear: jest.fn() }),
}))
jest.mock('./src/hooks/useLiaison', () => ({
	useLiaisonState: () => 'up',
	useLiaisonDurationMs: () => null,
	useLiaisonBannerVisible: () => false,
}))

// Every screen the Stack can mount, stood in as a spy that renders nothing: this
// suite only cares which one gets rendered, never their own internals (each has its
// own test file already).
const mockLoginScreen = jest.fn((_props: unknown) => null)
jest.mock('./src/screens/LoginScreen', () => ({ LoginScreen: (props: unknown) => mockLoginScreen(props) }))
const mockForgotPasswordScreen = jest.fn((_props: unknown) => null)
jest.mock('./src/screens/ForgotPasswordScreen', () => ({
	ForgotPasswordScreen: (props: unknown) => mockForgotPasswordScreen(props),
}))
const mockOperationPickerScreen = jest.fn((_props: unknown) => null)
jest.mock('./src/screens/OperationPickerScreen', () => ({
	OperationPickerScreen: (props: unknown) => mockOperationPickerScreen(props),
}))
const mockMainTabs = jest.fn((_props: unknown) => null)
jest.mock('./src/screens/MainTabs', () => ({ MainTabs: (props: unknown) => mockMainTabs(props) }))
jest.mock('./src/screens/ServerSwitchScreen', () => ({ ServerSwitchScreen: () => null }))
jest.mock('./src/screens/AccountSwitchScreen', () => ({ AccountSwitchScreen: () => null }))
const mockJoinOperationScreen = jest.fn((_props: unknown) => null)
jest.mock('./src/screens/JoinOperationScreen', () => ({
	JoinOperationScreen: (props: unknown) => mockJoinOperationScreen(props),
}))
const mockResetPasswordScreen = jest.fn((_props: unknown) => null)
jest.mock('./src/screens/ResetPasswordScreen', () => ({
	ResetPasswordScreen: (props: unknown) => mockResetPasswordScreen(props),
}))
const mockJoinCreateAccountScreen = jest.fn((_props: unknown) => null)
jest.mock('./src/screens/JoinCreateAccountScreen', () => ({
	JoinCreateAccountScreen: (props: unknown) => mockJoinCreateAccountScreen(props),
}))

let mockActiveOperationId: string | null = null
jest.mock('./src/lib/active-operation', () => ({
	loadActiveOperationId: () => Promise.resolve(mockActiveOperationId),
}))

function renderRoot(queryClient: QueryClient) {
	return TestRenderer.create(
		<QueryClientProvider client={queryClient}>
			<NavigationContainer>
				<RootNavigator
					initialJoinLink={null}
					inOperation={false}
					initialActiveOperationId={mockActiveOperationId}
				/>
			</NavigationContainer>
		</QueryClientProvider>,
	)
}

describe('RootNavigator sign-out→sign-in resync', () => {
	beforeEach(() => {
		mockSession = null
		mockActiveOperationId = null
		mockLoginScreen.mockClear()
		mockOperationPickerScreen.mockClear()
		mockMainTabs.mockClear()
	})

	it('drops the stale activeOperationId once the session that tracked it ends, so the next login lands on the picker', async () => {
		// First account: cold-started already tracking an Operation (the ordinary
		// case), opens straight on Main.
		mockSession = { user: { id: 'user-a', name: 'Alex' } }
		mockActiveOperationId = 'operation-1'
		const queryClient = new QueryClient()
		let root: TestRenderer.ReactTestRenderer | undefined
		await act(async () => {
			root = renderRoot(queryClient)
		})
		expect(mockMainTabs).toHaveBeenCalledTimes(1)
		expect(mockOperationPickerScreen).not.toHaveBeenCalled()

		// Signs out: `useSignOut`'s real flow calls `stopPositionTracking('sign-out')`,
		// which clears the persisted Operation (modeled here by `session` alone going
		// null, the fact `RootNavigator` itself reacts to).
		mockSession = null
		await act(async () => {
			root?.update(
				<QueryClientProvider client={queryClient}>
					<NavigationContainer>
						<RootNavigator
							initialJoinLink={null}
							inOperation={false}
							initialActiveOperationId="operation-1"
						/>
					</NavigationContainer>
				</QueryClientProvider>,
			)
		})
		// Not `toHaveBeenCalledTimes(1)`: the fix's own effect (resetting
		// `activeOperationId`) fires a second render once `session` goes null,
		// legitimately re-rendering the still-mounted Login screen: the point here is
		// only that it is Login, not Main, that is on screen.
		expect(mockLoginScreen).toHaveBeenCalled()

		// A second account signs in on this device during the same app run (no restart:
		// `initialActiveOperationId` is unchanged, still "operation-1", exactly the
		// stale prop App.tsx would still be holding if it never reloaded storage).
		// Before the fix this landed straight on Main with the first account's
		// Operation; the fix is that RootNavigator's own `activeOperationId` state was
		// already reset to null on the sign-out edge above, so this new session sees
		// nothing tracked.
		mockSession = { user: { id: 'user-b', name: 'Blake' } }
		mockMainTabs.mockClear()
		mockOperationPickerScreen.mockClear()
		await act(async () => {
			root?.update(
				<QueryClientProvider client={queryClient}>
					<NavigationContainer>
						<RootNavigator
							initialJoinLink={null}
							inOperation={false}
							initialActiveOperationId="operation-1"
						/>
					</NavigationContainer>
				</QueryClientProvider>,
			)
		})
		expect(mockOperationPickerScreen).toHaveBeenCalledTimes(1)
		expect(mockMainTabs).not.toHaveBeenCalled()
	})
})
