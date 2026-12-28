import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { TextInput } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { LoginScreen } from './LoginScreen'
import { MAGIC_LINK_RESEND_COOLDOWN_MS } from './MagicLinkForm'

// After the link is sent: the address, « Renvoyer le lien » after a minute,
// « Changer d’adresse », and the email kept across « Mot de passe » / « Lien magique ».

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)
jest.mock('../components/ServerPickerModal', () => ({ ServerPickerModal: () => null }))
jest.mock('../components/LanguagePicker', () => ({ LanguagePicker: () => null }))

const mockedAuthClient = {
	signIn: { email: jest.fn(), magicLink: jest.fn() },
	twoFactor: { verifyTotp: jest.fn(), verifyBackupCode: jest.fn() },
}
jest.mock('../lib/auth-client', () => ({ useAuthClient: () => mockedAuthClient }))
jest.mock('../lib/server-profile', () => ({
	...jest.requireActual('../lib/server-profile'),
	useServerProfile: () => {
		const profile = {
			id: 'local',
			label: 'Local',
			apiUrl: 'http://localhost:3002',
			requestOrigin: 'http://localhost:5173',
			mapStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
		}
		return { profile, availableProfiles: [profile], offgridAddress: '', setProfile: jest.fn() }
	},
}))

const EMAIL = 'field@example.test'
let renderer: TestRenderer.ReactTestRenderer | null = null

beforeEach(() => {
	jest.clearAllMocks()
	jest.useFakeTimers()
	mockedAuthClient.signIn.magicLink.mockResolvedValue({ data: { status: true }, error: null })
})

afterEach(async () => {
	const current = renderer
	if (current) await act(() => current.unmount())
	renderer = null
	jest.useRealTimers()
})

async function render() {
	await act(async () => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={createI18nInstance('fr')}>
				<LoginScreen navigation={{ navigate: jest.fn() }} />
			</I18nextProvider>,
		)
	})
	return renderer as TestRenderer.ReactTestRenderer
}

const byLabel = (root: TestRenderer.ReactTestRenderer, label: string) =>
	root.root.findByProps({ accessibilityLabel: label })

async function press(root: TestRenderer.ReactTestRenderer, label: string) {
	await act(async () => {
		await byLabel(root, label).props.onPress()
	})
}

function typeEmail(root: TestRenderer.ReactTestRenderer, value: string) {
	const [input] = root.root.findAllByType(TextInput)
	act(() => input?.props.onChangeText(value))
}

const emailValue = (root: TestRenderer.ReactTestRenderer) =>
	root.root.findAllByType(TextInput)[0]?.props.value

async function sendLink() {
	const root = await render()
	await press(root, 'Lien magique')
	typeEmail(root, EMAIL)
	await press(root, 'M’envoyer un lien de connexion')
	return root
}

describe('LoginScreen, magic link sent', () => {
	it('recalls the address the link went to', async () => {
		const root = await sendLink()

		expect(JSON.stringify(root.toJSON())).toContain(`Envoyé à ${EMAIL}.`)
	})

	it('sends no new link before 60 seconds', async () => {
		const root = await sendLink()
		const resend = () => byLabel(root, 'Renvoyer le lien')

		expect(resend().props.disabled).toBe(true)
		act(() => jest.advanceTimersByTime(MAGIC_LINK_RESEND_COOLDOWN_MS - 1))
		expect(resend().props.disabled).toBe(true)
		act(() => jest.advanceTimersByTime(1))
		expect(resend().props.disabled).toBe(false)

		await press(root, 'Renvoyer le lien')
		expect(mockedAuthClient.signIn.magicLink).toHaveBeenCalledTimes(2)
		expect(resend().props.disabled).toBe(true)
	})

	it('goes back to the email field with « Changer d’adresse », still within the minute', async () => {
		const root = await sendLink()
		await press(root, 'Changer d’adresse')

		expect(emailValue(root)).toBe(EMAIL)
		const send = () => byLabel(root, 'M’envoyer un lien de connexion')
		expect(send().props.disabled).toBe(true)
		act(() => jest.advanceTimersByTime(MAGIC_LINK_RESEND_COOLDOWN_MS))
		expect(send().props.disabled).toBe(false)
	})

	it('keeps the minute across a switch to « Mot de passe » and back', async () => {
		const root = await sendLink()
		await press(root, 'Mot de passe')
		await press(root, 'Lien magique')

		expect(byLabel(root, 'M’envoyer un lien de connexion').props.disabled).toBe(true)
	})

	it('keeps the typed email from « Mot de passe » to « Lien magique » and back', async () => {
		const root = await render()
		typeEmail(root, EMAIL)
		await press(root, 'Lien magique')
		expect(emailValue(root)).toBe(EMAIL)

		typeEmail(root, 'other@example.test')
		await press(root, 'Mot de passe')
		expect(emailValue(root)).toBe('other@example.test')
	})
})
