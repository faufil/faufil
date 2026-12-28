// Signing out then back in, without restarting the app, crashed it when the
// first session had opened straight on the map. App.test.tsx's stack stand-in
// re-reads `initialRouteName` on every screen swap; the real navigator does not: its
// router is built once, with the first mount's options, so the sign-in swap fell back
// to `Main` again, without an Operation. This suite runs RootNavigator over the real
// react-navigation router (StackRouter + useNavigationBuilder), with only the native
// views replaced, so that behaviour is the one under test.
import { NavigationContainer } from '@react-navigation/native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'

import { RootNavigator } from './RootNavigator'

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)
jest.mock('../hooks/useSafeAreaTopInset', () => ({ useSafeAreaTopInset: () => 0 }))

jest.mock('@react-navigation/native-stack', () => {
	const { createElement } = require('react')
	const {
		StackRouter,
		createNavigatorFactory,
		useNavigationBuilder,
	} = require('@react-navigation/native')
	function Navigator({
		id,
		initialRouteName,
		children,
		screenOptions,
	}: {
		id?: string
		initialRouteName?: string
		children?: unknown
		screenOptions?: unknown
	}) {
		const { state, descriptors, NavigationContent } = useNavigationBuilder(StackRouter, {
			id,
			initialRouteName,
			children,
			screenOptions,
		})
		const focused = state.routes[state.index]
		return createElement(NavigationContent, null, descriptors[focused.key].render())
	}
	return { createNativeStackNavigator: createNavigatorFactory(Navigator) }
})

let mockSession: { user: { id: string; name: string; email: string } } | null = null
jest.mock('../hooks/useFieldSession', () => ({
	useFieldSession: () => ({ session: mockSession, source: 'live', isPending: false }),
}))
let mockSessionRevoked = false
jest.mock('../hooks/useSessionRevocationWipe', () => ({
	useSessionRevocationWipe: () => ({ wiped: mockSessionRevoked, clear: () => undefined }),
}))

jest.mock('../hooks/useSentryIdentity', () => ({ useSentryIdentity: () => undefined }))
jest.mock('../hooks/useSoloAnswerDelivery', () => ({ SoloAnswerDelivery: () => null }))
jest.mock('../hooks/useAppStateTelemetry', () => ({ useAppStateTelemetry: () => undefined }))
jest.mock('../hooks/useSignOutResidueMessage', () => ({ useSignOutResidueMessage: () => null }))
jest.mock('../hooks/useMagicLinkDeepLink', () => ({
	useMagicLinkDeepLink: () => ({
		verifying: false,
		error: null,
		retry: () => undefined,
		accountSwitch: { pending: false },
	}),
}))
jest.mock('../hooks/useResetPasswordDeepLink', () => ({
	useResetPasswordDeepLink: () => ({ token: null, linkError: null, clear: () => undefined }),
}))
jest.mock('../hooks/useOperationJoinLinkDeepLink', () => ({
	useOperationJoinLinkDeepLink: () => ({
		joinLinkId: null,
		linkError: null,
		clear: () => undefined,
	}),
}))
jest.mock('../hooks/useLiaison', () => ({
	useLiaisonState: () => 'up',
	useLiaisonDurationMs: () => null,
	useLiaisonBannerVisible: () => false,
}))

const mockLoginScreen = jest.fn((_props: { sessionRevokedMessageVisible: boolean }) => null)
jest.mock('../screens/LoginScreen', () => ({
	LoginScreen: (props: { sessionRevokedMessageVisible: boolean }) => mockLoginScreen(props),
}))
jest.mock('../screens/ForgotPasswordScreen', () => ({ ForgotPasswordScreen: () => null }))
const mockOperationPickerScreen = jest.fn((_props: unknown) => null)
jest.mock('../screens/OperationPickerScreen', () => ({
	OperationPickerScreen: (props: unknown) => mockOperationPickerScreen(props),
}))
// The real MainTabs reads `route.params.operationId` on its first line: mounted
// without an Operation, it throws, which is the crash this file guards against.
const mockMainTabs = jest.fn(({ route }: { route: { params?: { operationId: string } } }) => {
	if (!route.params?.operationId) throw new Error('Main mounted without an Operation')
	return null
})
jest.mock('../screens/MainTabs', () => ({
	MainTabs: (props: { route: { params?: { operationId: string } } }) => mockMainTabs(props),
}))
jest.mock('../screens/ServerSwitchScreen', () => ({ ServerSwitchScreen: () => null }))
jest.mock('../screens/AccountSwitchScreen', () => ({ AccountSwitchScreen: () => null }))
jest.mock('../screens/JoinOperationScreen', () => ({ JoinOperationScreen: () => null }))
jest.mock('../screens/ResetPasswordScreen', () => ({ ResetPasswordScreen: () => null }))
jest.mock('../screens/JoinCreateAccountScreen', () => ({ JoinCreateAccountScreen: () => null }))

const alex = { user: { id: 'user-a', name: 'Alex', email: 'alex@example.org' } }
const blake = { user: { id: 'user-b', name: 'Blake', email: 'blake@example.org' } }

function tree(queryClient: QueryClient) {
	// `initialActiveOperationId` never changes: App reads it once at cold start and
	// keeps passing the same value for the whole run.
	return (
		<QueryClientProvider client={queryClient}>
			<NavigationContainer>
				<RootNavigator
					initialJoinLink={null}
					inOperation={false}
					initialActiveOperationId="operation-1"
				/>
			</NavigationContainer>
		</QueryClientProvider>
	)
}

async function openTrackingOperation() {
	const queryClient = new QueryClient()
	mockSession = alex
	let root: TestRenderer.ReactTestRenderer | undefined
	await act(async () => {
		root = TestRenderer.create(tree(queryClient))
	})
	if (!root) throw new Error('not rendered')
	const rendered = root
	return {
		async setSession(session: typeof mockSession, { revoked = false } = {}) {
			mockSession = session
			mockSessionRevoked = revoked
			await act(async () => {
				rendered.update(tree(queryClient))
			})
		},
	}
}

function mainTabsOperationIds() {
	return mockMainTabs.mock.calls.map(([props]) => props.route.params?.operationId)
}

describe('RootNavigator across sessions', () => {
	beforeEach(() => {
		mockSession = null
		mockSessionRevoked = false
		jest.clearAllMocks()
	})

	it('opens a tracked Operation straight on the map, without the list', async () => {
		await openTrackingOperation()
		expect(mainTabsOperationIds()).toEqual(['operation-1'])
		expect(mockOperationPickerScreen).not.toHaveBeenCalled()
	})

	it('shows the Operations list after signing out and back in with the same account', async () => {
		const app = await openTrackingOperation()
		await app.setSession(null)
		expect(mockLoginScreen).toHaveBeenCalled()

		mockMainTabs.mockClear()
		await app.setSession(alex)
		expect(mockOperationPickerScreen).toHaveBeenCalled()
		expect(mockMainTabs).not.toHaveBeenCalled()
	})

	it('shows the second account the Operations list, and nothing of the first', async () => {
		const app = await openTrackingOperation()
		await app.setSession(null)

		mockMainTabs.mockClear()
		await app.setSession(blake)
		expect(mockOperationPickerScreen).toHaveBeenCalled()
		expect(mockMainTabs).not.toHaveBeenCalled()
	})

	it('shows the Operations list after the server revokes the session and the user signs in again', async () => {
		const app = await openTrackingOperation()
		await app.setSession(null, { revoked: true })
		expect(mockLoginScreen).toHaveBeenLastCalledWith(
			expect.objectContaining({ sessionRevokedMessageVisible: true }),
		)

		mockMainTabs.mockClear()
		await app.setSession(alex)
		expect(mockOperationPickerScreen).toHaveBeenCalled()
		expect(mockMainTabs).not.toHaveBeenCalled()
	})
})
