import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import { TextInput } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { ForgotPasswordScreen } from './ForgotPasswordScreen'
import { JoinCreateAccountScreen } from './JoinCreateAccountScreen'
import { LoginScreen } from './LoginScreen'

// iOS underlined the typed address as a spelling mistake. Every field that
// takes an e-mail address turns autocorrect and spellcheck off.

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)
jest.mock('../components/ServerPickerModal', () => ({ ServerPickerModal: () => null }))
jest.mock('../components/LanguagePicker', () => ({ LanguagePicker: () => null }))
jest.mock('../lib/server-profile', () => ({
	...jest.requireActual('../lib/server-profile'),
	useServerProfile: () => ({
		profile: { id: 'local', label: 'Local', apiUrl: 'http://localhost:3002' },
		availableProfiles: [],
		offgridAddress: '',
		setProfile: jest.fn(),
	}),
}))

const mockAuthClient = {
	signIn: { email: jest.fn(), magicLink: jest.fn() },
	twoFactor: { verifyTotp: jest.fn(), verifyBackupCode: jest.fn() },
	requestPasswordReset: jest.fn(),
}
jest.mock('../lib/auth-client', () => ({ useAuthClient: () => mockAuthClient }))

const mockLink = {
	organizationName: 'Secours du Val',
	organizationLogoUrl: null,
	operationName: 'Marathon Paris',
	role: 'MEMBER',
	revokedAt: null,
	operationClosed: false,
}
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		operationJoinLink: {
			get: {
				queryOptions: () => ({
					queryKey: ['join-link'],
					queryFn: () => Promise.resolve(mockLink),
					initialData: mockLink,
				}),
			},
		},
	}),
}))

const EMAIL_FIELD = { keyboardType: 'email-address', autoCorrect: false, spellCheck: false }

let renderer: TestRenderer.ReactTestRenderer | null = null
let queryClient: QueryClient | null = null

afterEach(async () => {
	const current = renderer
	if (current) await act(async () => current.unmount())
	queryClient?.clear()
	renderer = null
	queryClient = null
})

async function render(screen: React.ReactElement): Promise<TestRenderer.ReactTestRenderer> {
	queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	const client = queryClient
	await act(async () => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={createI18nInstance('fr')}>
				<QueryClientProvider client={client}>{screen}</QueryClientProvider>
			</I18nextProvider>,
		)
	})
	await act(async () => {
		await Promise.resolve()
	})
	if (!renderer) throw new Error('not rendered')
	return renderer
}

function emailInput(root: TestRenderer.ReactTestRenderer) {
	const [input] = root.root
		.findAllByType(TextInput)
		.filter((field) => field.props.keyboardType === 'email-address')
	if (!input) throw new Error('no e-mail field')
	return input
}

describe('e-mail fields', () => {
	it('LoginScreen, in both modes', async () => {
		const root = await render(<LoginScreen navigation={{ navigate: jest.fn() }} />)
		expect(emailInput(root).props).toMatchObject(EMAIL_FIELD)

		const magicLinkTab = root.root.findByProps({ accessibilityLabel: 'Lien magique' })
		act(() => {
			magicLinkTab.props.onPress()
		})
		expect(emailInput(root).props).toMatchObject(EMAIL_FIELD)
	})

	it('ForgotPasswordScreen', async () => {
		const root = await render(
			<ForgotPasswordScreen navigation={{ goBack: jest.fn() }} route={{ params: undefined }} />,
		)
		expect(emailInput(root).props).toMatchObject(EMAIL_FIELD)
	})

	it('JoinCreateAccountScreen', async () => {
		const root = await render(<JoinCreateAccountScreen joinLinkId="link-1" onAbandon={jest.fn()} />)
		expect(emailInput(root).props).toMatchObject(EMAIL_FIELD)
	})
})
