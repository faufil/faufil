import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { Appearance, StatusBar, StyleSheet, TextInput } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { persistThemePreference } from '../lib/theme-preference'
import { AppearanceProvider } from '../theme/AppearanceProvider'
import { themeColors } from '../theme/tokens'
import { LoginScreen } from './LoginScreen'

// The « Thème » setting and the app version, under the form, before signing in.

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
jest.mock('../lib/app-version', () => ({ getAppVersionValue: () => '1.60.0 (1700)' }))
jest.mock('../lib/theme-preference', () => ({
	...jest.requireActual('../lib/theme-preference'),
	persistThemePreference: jest.fn(() => Promise.resolve()),
}))
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
	__esModule: true,
	default: jest.fn(() => 'dark'),
}))

const mockAuthClient = {
	signIn: { email: jest.fn(), magicLink: jest.fn() },
	twoFactor: { verifyTotp: jest.fn(), verifyBackupCode: jest.fn() },
}
jest.mock('../lib/auth-client', () => ({ useAuthClient: () => mockAuthClient }))

let renderer: TestRenderer.ReactTestRenderer | null = null

beforeEach(() => {
	jest.clearAllMocks()
	jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {})
	jest.spyOn(StatusBar, 'setBarStyle').mockImplementation(() => {})
})

afterEach(async () => {
	const current = renderer
	if (current) await act(() => current.unmount())
	renderer = null
	jest.restoreAllMocks()
})

async function render(): Promise<TestRenderer.ReactTestRenderer> {
	await act(async () => {
		renderer = TestRenderer.create(
			<AppearanceProvider initialPreference="system">
				<I18nextProvider i18n={createI18nInstance('fr')}>
					<LoginScreen navigation={{ navigate: jest.fn() }} />
				</I18nextProvider>
			</AppearanceProvider>,
		)
	})
	if (!renderer) throw new Error('not rendered')
	return renderer
}

function choice(tree: TestRenderer.ReactTestRenderer, id: string) {
	return tree.root.find((node) => node.props.testID === `theme-choice-${id}` && node.props.onPress)
}

function paintsBackground(tree: TestRenderer.ReactTestRenderer, color: string): boolean {
	return tree.root
		.findAll((node) => typeof node.type === 'string')
		.some((node) => StyleSheet.flatten(node.props.style)?.backgroundColor === color)
}

describe('LoginScreen footer', () => {
	it('a tap on « Clair » switches the screen to light and stores the choice', async () => {
		const tree = await render()
		expect(paintsBackground(tree, themeColors.dark.background)).toBe(true)

		await act(async () => choice(tree, 'light').props.onPress())

		expect(persistThemePreference).toHaveBeenCalledWith('light')
		expect(Appearance.setColorScheme).toHaveBeenCalledWith('light')
		expect(choice(tree, 'light').props.accessibilityState).toEqual({ selected: true })
		expect(paintsBackground(tree, themeColors.light.background)).toBe(true)
		expect(paintsBackground(tree, themeColors.dark.background)).toBe(false)
	})

	it('keeps the email and password already typed when the theme changes', async () => {
		const tree = await render()
		const [email, password] = tree.root.findAllByType(TextInput)
		act(() => {
			email.props.onChangeText('field@example.test')
			password.props.onChangeText('secret')
		})

		await act(async () => choice(tree, 'light').props.onPress())

		const [emailAfter, passwordAfter] = tree.root.findAllByType(TextInput)
		expect(emailAfter.props.value).toBe('field@example.test')
		expect(passwordAfter.props.value).toBe('secret')
	})

	it('shows the version on the credentials step and on the two-factor code step', async () => {
		const tree = await render()
		expect(JSON.stringify(tree.toJSON())).toContain('1.60.0 (1700)')

		mockAuthClient.signIn.email.mockResolvedValue({
			data: { twoFactorRedirect: true },
			error: null,
		})
		const [email, password] = tree.root.findAllByType(TextInput)
		act(() => {
			email.props.onChangeText('field@example.test')
			password.props.onChangeText('secret')
		})
		await act(async () => {
			await tree.root.findByProps({ accessibilityLabel: 'Se connecter' }).props.onPress()
		})

		expect(tree.root.findAllByType(TextInput)).toHaveLength(1)
		expect(JSON.stringify(tree.toJSON())).toContain('1.60.0 (1700)')
		expect(choice(tree, 'dark')).toBeTruthy()
	})

	it('gives each theme choice a touch area of at least 44 px', async () => {
		const tree = await render()
		for (const id of ['system', 'light', 'dark']) {
			const node = choice(tree, id)
			const style = StyleSheet.flatten(node.props.style)
			const slop = node.props.hitSlop ?? {}
			expect(style.minHeight + (slop.top ?? 0) + (slop.bottom ?? 0)).toBeGreaterThanOrEqual(44)
			expect(style.minWidth + (slop.left ?? 0) + (slop.right ?? 0)).toBeGreaterThanOrEqual(44)
		}
	})
})
