import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { TextInput } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { installFakeBackHandler } from '../test-utils/fake-back-handler'
import { LoginScreen } from './LoginScreen'

// Android back on the code step of a 2FA sign-in returns to the email and
// password, still filled in.

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)
jest.mock('../components/ServerPickerModal', () => ({ ServerPickerModal: () => null }))
jest.mock('../components/LanguagePicker', () => ({ LanguagePicker: () => null }))
jest.mock('../components/ServerBadge', () => ({ ServerBadge: () => null }))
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
}
jest.mock('../lib/auth-client', () => ({ useAuthClient: () => mockAuthClient }))

let renderer: TestRenderer.ReactTestRenderer | null = null
async function renderAtCodeStep() {
	mockAuthClient.signIn.email.mockResolvedValue({ data: { twoFactorRedirect: true }, error: null })
	const i18n = createI18nInstance('fr')
	await act(async () => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={i18n}>
				<LoginScreen navigation={{ navigate: jest.fn() }} />
			</I18nextProvider>,
		)
	})
	const screen = renderer as TestRenderer.ReactTestRenderer
	const [email, password] = screen.root.findAllByType(TextInput)
	act(() => {
		email.props.onChangeText('field@example.test')
		password.props.onChangeText('correct-horse-battery-staple')
	})
	await act(async () => {
		await screen.root.findByProps({ accessibilityLabel: 'Se connecter' }).props.onPress()
	})
	return screen
}

afterEach(async () => {
	await act(async () => renderer?.unmount())
	renderer = null
	jest.restoreAllMocks()
})

describe('LoginScreen and Android back', () => {
	it('returns from the code step to the email and password', async () => {
		const { pressBack } = installFakeBackHandler()
		const screen = await renderAtCodeStep()
		expect(screen.root.findAllByType(TextInput)).toHaveLength(1)

		let handled = false
		await act(async () => {
			handled = pressBack()
		})

		expect(handled).toBe(true)
		const inputs = screen.root.findAllByType(TextInput)
		expect(inputs.map((input) => input.props.value)).toEqual([
			'field@example.test',
			'correct-horse-battery-staple',
		])
		expect(pressBack()).toBe(false)
	}, 15_000)
})
