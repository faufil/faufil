// sign-in with 2FA, end to end on the app side: the real RootNavigator,
// LoginScreen, useFieldSession and Better Auth client, with only `fetch` simulated.
// LoginScreen.test.tsx stubs the auth client and App.test.tsx pins `isPending` to
// false, so neither could see the session refetch Better Auth runs after
// `/sign-in/email` swap the whole navigator to the splash screen and drop the code step.
import { createI18nInstance } from '@faufil/i18n'
import { NavigationContainer } from '@react-navigation/native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import { TextInput } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import * as Keychain from 'react-native-keychain'

import { AuthClientProvider, createFieldAuthClient, loadCachedToken } from '../lib/auth-client'
import type { ServerProfile } from '../lib/server-profile'
import { RootNavigator } from './RootNavigator'

jest.mock('react-native-keychain', () => ({
	getGenericPassword: jest.fn().mockResolvedValue(false),
	setGenericPassword: jest.fn().mockResolvedValue(true),
	resetGenericPassword: jest.fn().mockResolvedValue(true),
}))
jest.mock('../hooks/useSafeAreaTopInset', () => ({ useSafeAreaTopInset: () => 0 }))

// Same stand-in as App.test.tsx (see its comment): only which screen is mounted matters.
jest.mock('@react-navigation/native-stack', () => {
	const { Fragment, createElement } = require('react')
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
	}: { initialRouteName?: string; children?: unknown }) {
		const items = flattenScreens(children) as Array<{
			props: {
				name: string
				children?: (props: unknown) => unknown
				component?: (props: unknown) => unknown
			}
		}>
		const active = items.find((item) => item.props.name === initialRouteName) ?? items[0]
		if (!active) return null
		const screenProps = { navigation: { navigate: jest.fn() }, route: { params: {} } }
		if (typeof active.props.children === 'function') return active.props.children(screenProps)
		if (active.props.component) return createElement(active.props.component, screenProps)
		return null
	}
	return { createNativeStackNavigator: () => ({ Navigator, Screen: () => null }) }
})

jest.mock('../hooks/useSentryIdentity', () => ({ useSentryIdentity: () => undefined }))
jest.mock('../hooks/useSoloAnswerDelivery', () => ({ SoloAnswerDelivery: () => null }))
jest.mock('../hooks/useAppStateTelemetry', () => ({ useAppStateTelemetry: () => undefined }))
jest.mock('../hooks/useSessionRevocationWipe', () => ({
	useSessionRevocationWipe: () => ({ wiped: false, clear: () => undefined }),
}))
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
	useLiaisonState: () => ({ status: 'up' }),
	useLiaisonDurationMs: () => null,
	useLiaisonBannerVisible: () => false,
}))
jest.mock('../components/ServerPickerModal', () => ({ ServerPickerModal: () => null }))
jest.mock('../components/LanguagePicker', () => ({ LanguagePicker: () => null }))

const mockProfile: ServerProfile = {
	id: 'local',
	label: 'Local',
	apiUrl: 'http://localhost:3002',
	requestOrigin: 'http://localhost:5173',
	mapStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
}
jest.mock('../lib/server-profile', () => ({
	...jest.requireActual('../lib/server-profile'),
	useServerProfile: () => ({
		profile: mockProfile,
		availableProfiles: [mockProfile],
		offgridAddress: '',
		setProfile: () => undefined,
	}),
}))

const mockOperationPicker = jest.fn((_props: unknown) => null)
jest.mock('../screens/OperationPickerScreen', () => ({
	OperationPickerScreen: (props: unknown) => mockOperationPicker(props),
}))
jest.mock('../screens/MainTabs', () => ({ MainTabs: () => null }))
jest.mock('../screens/ServerSwitchScreen', () => ({ ServerSwitchScreen: () => null }))
jest.mock('../screens/AccountSwitchScreen', () => ({ AccountSwitchScreen: () => null }))

const USER = {
	id: 'u1',
	name: 'Camille',
	email: 'camille@example.test',
	emailVerified: true,
	image: null,
	twoFactorEnabled: true,
	createdAt: '2026-01-01T00:00:00.000Z',
	updatedAt: '2026-01-01T00:00:00.000Z',
}
const SESSION = {
	user: USER,
	session: { id: 's1', userId: 'u1', expiresAt: '2027-01-01T00:00:00.000Z', token: 'tok-1' },
}
const TOTP = '123456'
const BACKUP_CODE = 'abcde-fghij'

// The server side of the flow, as Better Auth answers it.
let signedIn = false
let networkDown = false
const requestedPaths: string[] = []

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json', ...headers },
	})
}

function verify(expected: string, init?: RequestInit) {
	const { code } = JSON.parse(String(init?.body ?? '{}')) as { code?: string }
	if (code !== expected) return json({ code: 'INVALID_CODE', message: 'Invalid code' }, 401)
	signedIn = true
	return json({ token: 'tok-1', user: USER }, 200, { 'set-auth-token': 'tok-1' })
}

async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
	const path = new URL(String(input instanceof Request ? input.url : input)).pathname
	requestedPaths.push(path)
	// Real latency: an instant answer lets React batch the refetch's `isPending: true`
	// away, and the splash screen this suite guards against never commits.
	await new Promise((resolve) => setTimeout(resolve, 30))
	if (networkDown) throw new TypeError('Network request failed')
	if (path.endsWith('/get-session')) return json(signedIn ? SESSION : null)
	if (path.endsWith('/sign-in/email')) return json({ twoFactorRedirect: true })
	if (path.endsWith('/two-factor/verify-totp')) return verify(TOTP, init)
	if (path.endsWith('/two-factor/verify-backup-code')) return verify(BACKUP_CODE, init)
	return json({ message: 'Not Found' }, 404)
}

let renderer: TestRenderer.ReactTestRenderer | null = null

beforeEach(async () => {
	await loadCachedToken() // Drop the previous test's cached sign-in
	signedIn = false
	networkDown = false
	requestedPaths.length = 0
	mockOperationPicker.mockClear()
	global.fetch = jest.fn(fakeFetch) as unknown as typeof fetch
})

afterEach(async () => {
	const current = renderer
	renderer = null
	if (current) await act(async () => current.unmount())
})

// Lets the client's fetches and the session store's own timers settle.
async function settle() {
	for (let i = 0; i < 5; i++) {
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 20))
		})
	}
}

async function mountApp() {
	const client = createFieldAuthClient(mockProfile)
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	await act(async () => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={createI18nInstance('fr')}>
				<QueryClientProvider client={queryClient}>
					<AuthClientProvider value={client}>
						<NavigationContainer>
							<RootNavigator
								initialJoinLink={null}
								inOperation={false}
								initialActiveOperationId={null}
							/>
						</NavigationContainer>
					</AuthClientProvider>
				</QueryClientProvider>
			</I18nextProvider>,
		)
	})
	if (!renderer) throw new Error('not rendered')
	return renderer
}

async function renderApp() {
	const root = await mountApp()
	await settle()
	return root
}

function inputLabels(root: TestRenderer.ReactTestRenderer) {
	return root.root.findAllByType(TextInput).map((input) => input.props.accessibilityLabel)
}

async function press(root: TestRenderer.ReactTestRenderer, label: string) {
	const button = root.root.findByProps({ accessibilityRole: 'button', accessibilityLabel: label })
	await act(async () => {
		await button.props.onPress()
	})
	await settle()
}

async function type(root: TestRenderer.ReactTestRenderer, label: string, value: string) {
	const input = root.root
		.findAllByType(TextInput)
		.find((candidate) => candidate.props.accessibilityLabel === label)
	if (!input)
		throw new Error(
			`no input ${label} in ${JSON.stringify(inputLabels(root))} ${requestedPaths.join(',')} ${text(root).slice(0, 600)}`,
		)
	await act(async () => input.props.onChangeText(value))
}

async function reachCodeStep() {
	const root = await renderApp()
	await type(root, 'Email', USER.email)
	await type(root, 'Mot de passe', 'correct-horse')
	await press(root, 'Se connecter')
	return root
}

function text(root: TestRenderer.ReactTestRenderer) {
	return JSON.stringify(root.toJSON())
}

describe('RootNavigator, sign-in with 2FA', () => {
	it('still shows the splash screen with a token until the first session read answers', async () => {
		;(Keychain.getGenericPassword as jest.Mock).mockResolvedValueOnce({ password: 'tok-0.sig' })
		await loadCachedToken()
		const root = await mountApp()
		expect(inputLabels(root)).toEqual([])
		expect(
			root.root.findAllByProps({ accessibilityLabel: 'Faufil Terrain' }).length,
		).toBeGreaterThan(0)

		await settle()
		expect(inputLabels(root)).toEqual(['Email', 'Mot de passe'])
	}, 30_000)

	it('keeps the code step once the session read that follows /sign-in/email has answered', async () => {
		const root = await reachCodeStep()

		const signInAt = requestedPaths.findIndex((path) => path.endsWith('/sign-in/email'))
		expect(signInAt).toBeGreaterThanOrEqual(0)
		expect(requestedPaths.slice(signInAt + 1).some((path) => path.endsWith('/get-session'))).toBe(
			true,
		)
		expect(inputLabels(root)).toEqual(['Code de vérification'])
	}, 30_000)

	it('opens the session on the right code and lands on the Operation list', async () => {
		const root = await reachCodeStep()
		await type(root, 'Code de vérification', TOTP)
		await press(root, 'Vérifier')

		expect(mockOperationPicker).toHaveBeenCalled()
		expect(inputLabels(root)).toEqual([])
	}, 30_000)

	it('opens the session with a backup code too', async () => {
		const root = await reachCodeStep()
		const [toggle] = root.root.findAll(
			(node) =>
				typeof node.props.onPress === 'function' &&
				node.findAll((child) => child.props.children === 'Utiliser un code de secours').length > 0,
		)
		await act(async () => toggle.props.onPress())
		await type(root, 'Code de vérification', BACKUP_CODE)
		await press(root, 'Vérifier')

		expect(mockOperationPicker).toHaveBeenCalled()
	}, 30_000)

	it('shows a translated error on a wrong code, and lets the user try again', async () => {
		const root = await reachCodeStep()
		await type(root, 'Code de vérification', '000000')
		await press(root, 'Vérifier')

		expect(text(root)).toContain('Code invalide')
		expect(text(root)).not.toContain('Invalid code')
		expect(inputLabels(root)).toEqual(['Code de vérification'])

		await type(root, 'Code de vérification', TOTP)
		await press(root, 'Vérifier')
		expect(mockOperationPicker).toHaveBeenCalled()
	}, 30_000)

	it('says the server is unreachable when the network drops while sending the code', async () => {
		const root = await reachCodeStep()
		await type(root, 'Code de vérification', TOTP)
		networkDown = true
		await press(root, 'Vérifier')

		expect(text(root)).toContain(mockProfile.apiUrl)
		const button = root.root.findByProps({
			accessibilityRole: 'button',
			accessibilityLabel: 'Vérifier',
		})
		expect(button.props.disabled).toBe(false)
	}, 30_000)
})
