// A magic link for an account with 2FA, end to end on the app side: the real
// RootNavigator, useMagicLinkDeepLink, LoginScreen, JoinCreateAccountScreen and Better
// Auth client, with only `fetch` and the opened link simulated. Same harness as
// RootNavigator.two-factor.test.tsx.
import { UNIVERSAL_LINK_DOMAIN } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { NavigationContainer } from '@react-navigation/native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import { Linking, TextInput } from 'react-native'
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

// Same stand-in as App.test.tsx: only which screen is mounted matters here.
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
jest.mock('../hooks/useResetPasswordDeepLink', () => ({
	useResetPasswordDeepLink: () => ({ token: null, linkError: null, clear: () => undefined }),
}))
let mockJoinLinkId: string | null = null
jest.mock('../hooks/useOperationJoinLinkDeepLink', () => ({
	useOperationJoinLinkDeepLink: () => ({
		joinLinkId: mockJoinLinkId,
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
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		operationJoinLink: {
			get: {
				queryOptions: ({ id }: { id: string }) => ({
					queryKey: ['operationJoinLink', id],
					queryFn: async () => ({
						id,
						operationName: 'Inondations',
						organizationName: 'Croix de Secours',
						organizationLogoUrl: null,
						role: 'member',
						revokedAt: null,
						operationClosed: false,
					}),
				}),
			},
		},
	}),
}))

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
const mockAccountSwitch = jest.fn((_props: unknown) => null)
jest.mock('../screens/AccountSwitchScreen', () => ({
	AccountSwitchScreen: (props: unknown) => mockAccountSwitch(props),
}))
const mockJoinOperation = jest.fn((_props: unknown) => null)
jest.mock('../screens/JoinOperationScreen', () => ({
	JoinOperationScreen: (props: unknown) => mockJoinOperation(props),
}))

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
const GOOD_TOKEN = 'good-token'
const LINK = (token: string) => `https://${UNIVERSAL_LINK_DOMAIN}/verify?token=${token}`

// The server side, as Better Auth answers it. `askCode` false: no code step.
let askCode = true
let challengeExpired = false
let signedIn = false

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json', ...headers },
	})
}

function verifyMagicLink(url: URL) {
	// An expired or used token: Better Auth redirects to an error page nothing serves.
	if (url.searchParams.get('token') !== GOOD_TOKEN) return json({ message: 'Not Found' }, 404)
	if (askCode) return json({ twoFactorRedirect: true })
	signedIn = true
	return json(SESSION, 200, { 'set-auth-token': 'tok-1' })
}

async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
	const url = new URL(String(input instanceof Request ? input.url : input))
	// Real latency, as in the two-factor login suite: an instant answer hides the refetch.
	await new Promise((resolve) => setTimeout(resolve, 30))
	if (url.pathname.endsWith('/get-session')) return json(signedIn ? SESSION : null)
	if (url.pathname.endsWith('/magic-link/verify')) return verifyMagicLink(url)
	if (url.pathname.endsWith('/two-factor/verify-totp')) {
		if (challengeExpired) {
			return json({ code: 'INVALID_TWO_FACTOR_COOKIE', message: 'Invalid two factor cookie' }, 401)
		}
		const { code } = JSON.parse(String(init?.body ?? '{}')) as { code?: string }
		if (code !== TOTP) return json({ code: 'INVALID_CODE', message: 'Invalid code' }, 401)
		signedIn = true
		return json({ token: 'tok-1', user: USER }, 200, { 'set-auth-token': 'tok-1' })
	}
	return json({ message: 'Not Found' }, 404)
}

let renderer: TestRenderer.ReactTestRenderer | null = null

beforeEach(async () => {
	await loadCachedToken() // Drop the previous test's cached sign-in
	askCode = true
	challengeExpired = false
	signedIn = false
	mockJoinLinkId = null
	mockOperationPicker.mockClear()
	mockJoinOperation.mockClear()
	mockAccountSwitch.mockClear()
	global.fetch = jest.fn(fakeFetch) as unknown as typeof fetch
	jest.spyOn(Linking, 'addEventListener').mockReturnValue({ remove: () => undefined } as never)
})

afterEach(async () => {
	const current = renderer
	renderer = null
	if (current) await act(async () => current.unmount())
	jest.restoreAllMocks()
})

async function settle() {
	for (let i = 0; i < 8; i++) {
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 20))
		})
	}
}

async function openLink(token: string) {
	jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(LINK(token))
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
	await settle()
	if (!renderer) throw new Error('not rendered')
	return renderer
}

function inputLabels(root: TestRenderer.ReactTestRenderer) {
	return root.root.findAllByType(TextInput).map((input) => input.props.accessibilityLabel)
}

function text(root: TestRenderer.ReactTestRenderer) {
	return JSON.stringify(root.toJSON())
}

async function giveCode(root: TestRenderer.ReactTestRenderer, code: string) {
	const input = root.root
		.findAllByType(TextInput)
		.find((candidate) => candidate.props.accessibilityLabel === 'Code de vérification')
	if (!input) throw new Error(`no code input in ${JSON.stringify(inputLabels(root))}`)
	await act(async () => input.props.onChangeText(code))
	const button = root.root.findByProps({
		accessibilityRole: 'button',
		accessibilityLabel: 'Vérifier',
	})
	await act(async () => {
		await button.props.onPress()
	})
	await settle()
}

describe('RootNavigator, magic link for an account with 2FA', () => {
	it('asks for the code, then opens the session on the right one', async () => {
		const root = await openLink(GOOD_TOKEN)
		expect(inputLabels(root)).toEqual(['Code de vérification'])
		expect(text(root)).not.toContain('Lien invalide')

		await giveCode(root, TOTP)
		expect(mockOperationPicker).toHaveBeenCalled()
		expect(inputLabels(root)).toEqual([])
	}, 30_000)

	it('resumes a pending join after the code', async () => {
		mockJoinLinkId = 'join-1'
		const root = await openLink(GOOD_TOKEN)
		expect(text(root)).toContain('Inondations')
		expect(inputLabels(root)).toEqual(['Code de vérification'])

		await giveCode(root, TOTP)
		expect(mockJoinOperation).toHaveBeenCalledWith(
			expect.objectContaining({ joinLinkId: 'join-1' }),
		)
	}, 30_000)

	it('still says the link is invalid when it expired or was already used', async () => {
		const root = await openLink('used-token')
		expect(inputLabels(root)).toEqual(['Email', 'Mot de passe'])
		expect(text(root)).toContain('Ce lien n’est plus valide.')
		expect(mockOperationPicker).not.toHaveBeenCalled()
	}, 30_000)

	it('says an expired request has expired, and leads back to sign-in', async () => {
		challengeExpired = true
		const root = await openLink(GOOD_TOKEN)
		await giveCode(root, TOTP)
		expect(text(root)).toContain('La demande de code a expiré. Reconnectez-vous.')
		expect(text(root)).not.toContain('Code invalide')

		const back = root.root.findByProps({
			accessibilityRole: 'button',
			accessibilityLabel: 'Retour à la connexion',
		})
		await act(async () => back.props.onPress())
		expect(inputLabels(root)).toEqual(['Email', 'Mot de passe'])
	}, 30_000)

	it('opens the session directly with a server that does not ask for the code', async () => {
		askCode = false
		const root = await openLink(GOOD_TOKEN)
		expect(mockOperationPicker).toHaveBeenCalled()
		expect(inputLabels(root)).toEqual([])
	}, 30_000)
})

// Cold start with a session already open: the link is held and the person is
// asked, before anything reaches `/magic-link/verify`.
describe('RootNavigator, sign-in link while signed in', () => {
	it('asks before switching account and sends nothing to verify', async () => {
		signedIn = true
		;(Keychain.getGenericPassword as jest.Mock).mockResolvedValueOnce({ password: 'tok-1' })
		await loadCachedToken()
		await openLink(GOOD_TOKEN)

		expect(mockAccountSwitch).toHaveBeenCalledWith(
			expect.objectContaining({ currentEmail: 'camille@example.test' }),
		)
		const paths = (global.fetch as jest.Mock).mock.calls.map(([input]) => String(input))
		expect(paths.some((path) => path.includes('/magic-link/verify'))).toBe(false)
	}, 30_000)
})
