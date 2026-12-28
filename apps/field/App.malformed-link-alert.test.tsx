import { createI18nInstance } from '@faufil/i18n'
import { NavigationContainer } from '@react-navigation/native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import { Alert } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { RootNavigator } from './App'

// Split from App.test.tsx (file-size ratchet) — same scaffolding, duplicated
// because App.test.tsx's own mocks are file-scoped.

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)
jest.mock('./src/hooks/useSafeAreaTopInset', () => ({ useSafeAreaTopInset: () => 0 }))

// Mirrors App.test.tsx's mock of this module, for the reason given there.
jest.mock('@react-navigation/native-stack', () => {
	const { Children, Fragment, createElement, useState } = require('react')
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
		if (active.props.component)
			return createElement(active.props.component, active.props.initialParams ?? {})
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
let mockMagicLinkError: { family: string } | null = null
jest.mock('./src/hooks/useMagicLinkDeepLink', () => ({
	useMagicLinkDeepLink: () => ({
		verifying: false,
		error: mockMagicLinkError,
		accountSwitch: { pending: false },
	}),
}))
jest.mock('./src/hooks/useResetPasswordDeepLink', () => ({
	useResetPasswordDeepLink: () => ({ token: null, linkError: null, clear: jest.fn() }),
}))
let mockJoinLinkError: { family: string } | null = null
jest.mock('./src/hooks/useOperationJoinLinkDeepLink', () => ({
	useOperationJoinLinkDeepLink: () => ({
		joinLinkId: null,
		linkError: mockJoinLinkError,
		clear: jest.fn(),
	}),
}))
jest.mock('./src/hooks/useLiaison', () => ({
	useLiaisonState: () => 'up',
	useLiaisonDurationMs: () => null,
	useLiaisonBannerVisible: () => false,
}))

jest.mock('./src/screens/LoginScreen', () => ({ LoginScreen: () => null }))
jest.mock('./src/screens/ForgotPasswordScreen', () => ({ ForgotPasswordScreen: () => null }))
jest.mock('./src/screens/OperationPickerScreen', () => ({ OperationPickerScreen: () => null }))
jest.mock('./src/screens/MainTabs', () => ({ MainTabs: () => null }))
jest.mock('./src/screens/ServerSwitchScreen', () => ({ ServerSwitchScreen: () => null }))
jest.mock('./src/screens/AccountSwitchScreen', () => ({ AccountSwitchScreen: () => null }))
jest.mock('./src/screens/JoinOperationScreen', () => ({ JoinOperationScreen: () => null }))
jest.mock('./src/screens/ResetPasswordScreen', () => ({ ResetPasswordScreen: () => null }))
jest.mock('./src/screens/JoinCreateAccountScreen', () => ({ JoinCreateAccountScreen: () => null }))

jest.mock('./src/lib/active-operation', () => ({
	loadActiveOperationId: () => Promise.resolve(null),
}))

function renderRoot() {
	const queryClient = new QueryClient()
	const i18n = createI18nInstance('fr')
	return TestRenderer.create(
		<I18nextProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<NavigationContainer>
					<RootNavigator
						initialJoinLink={null}
						inOperation={false}
						initialActiveOperationId={null}
					/>
				</NavigationContainer>
			</QueryClientProvider>
		</I18nextProvider>,
	)
}

// A malformed deep link opened while already signed in (the exact
// "phone in a pocket mid-Operation" scenario the issue calls out) has no
// fallback screen to surface on: session is truthy, so Login never mounts.
describe('RootNavigator malformed deep link while signed in', () => {
	let alertSpy: jest.SpyInstance

	beforeEach(() => {
		mockSession = { user: { id: 'user-a', name: 'Alex' } }
		mockJoinLinkError = null
		mockMagicLinkError = null
		alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
	})

	afterEach(() => {
		alertSpy.mockRestore()
	})

	it('surfaces an explicit alert instead of silently dropping the link', async () => {
		mockJoinLinkError = { family: 'malformed-link' }
		await act(async () => {
			renderRoot()
		})

		expect(alertSpy).toHaveBeenCalledTimes(1)
		expect(alertSpy).toHaveBeenCalledWith('Ce lien n’est pas valide.')
	})

	it('surfaces an explicit alert for a malformed magic link too (needs-fixes review gap)', async () => {
		mockMagicLinkError = { family: 'malformed-link' }
		await act(async () => {
			renderRoot()
		})

		expect(alertSpy).toHaveBeenCalledTimes(1)
		expect(alertSpy).toHaveBeenCalledWith('Ce lien n’est pas valide.')
	})

	it('stays silent when no deep link failed to parse', async () => {
		await act(async () => {
			renderRoot()
		})

		expect(alertSpy).not.toHaveBeenCalled()
	})
})
