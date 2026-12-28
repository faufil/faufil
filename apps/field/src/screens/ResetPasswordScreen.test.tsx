import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { ScrollView, TextInput } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { ResetPasswordScreen } from './ResetPasswordScreen'

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)

const mockedAuthClient = {
	resetPassword: jest.fn(),
}

jest.mock('../lib/auth-client', () => ({
	useAuthClient: () => mockedAuthClient,
}))

const mockOnDone = jest.fn()

beforeEach(() => {
	jest.clearAllMocks()
})

async function renderScreen(token: string, scheme?: ColorScheme) {
	const i18n = createI18nInstance('fr')
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				<I18nextProvider i18n={i18n}>
					<ResetPasswordScreen token={token} onDone={mockOnDone} />
				</I18nextProvider>,
			),
		)
	})
	return renderer
}

async function submitNewPassword(renderer: TestRenderer.ReactTestRenderer, password: string) {
	const [passwordInput] = renderer.root.findAllByType(TextInput)
	act(() => {
		passwordInput.props.onChangeText(password)
	})
	const submitButton = renderer.root.findByProps({ accessibilityLabel: 'Réinitialiser' })
	await act(async () => {
		await submitButton.props.onPress()
	})
}

describe('ResetPasswordScreen', () => {
	it('submits the new password with the deep-linked token and shows success', async () => {
		mockedAuthClient.resetPassword.mockResolvedValue({ data: { status: true }, error: null })

		const renderer = await renderScreen('deep-link-token')
		await submitNewPassword(renderer, 'new-correct-horse-battery')

		expect(mockedAuthClient.resetPassword).toHaveBeenCalledWith({
			newPassword: 'new-correct-horse-battery',
			token: 'deep-link-token',
		})
		expect(JSON.stringify(renderer.toJSON())).toContain(
			'Mot de passe réinitialisé, vous pouvez maintenant vous connecter.',
		)
	})

	it('shows an explicit error, not a silent no-op, for an expired or already-used token', async () => {
		mockedAuthClient.resetPassword.mockResolvedValue({
			data: null,
			error: { status: 400, statusText: 'Bad Request', message: 'invalid token' },
		})

		const renderer = await renderScreen('stale-token')
		await submitNewPassword(renderer, 'new-correct-horse-battery')

		expect(JSON.stringify(renderer.toJSON())).toContain(
			'Ce lien de réinitialisation est invalide ou a expiré.',
		)
	})

	it('calls onDone when the user taps back to login after success', async () => {
		mockedAuthClient.resetPassword.mockResolvedValue({ data: { status: true }, error: null })

		const renderer = await renderScreen('deep-link-token')
		await submitNewPassword(renderer, 'new-correct-horse-battery')

		const backButton = renderer.root.findByProps({ accessibilityLabel: 'Retour à la connexion' })
		await act(async () => {
			backButton.props.onPress()
		})
		expect(mockOnDone).toHaveBeenCalled()
	})

	// At a large accessibility font scale, this screen's card could exceed
	// the viewport with no way to reach the "Réinitialiser" button.
	it('wraps its content in a ScrollView so an oversized card remains scrollable', async () => {
		const renderer = await renderScreen('deep-link-token')
		expect(renderer.root.findAllByType(ScrollView)).toHaveLength(1)
	})
})

describe('ResetPasswordScreen, dark theme', () => {
	it('paints only dark colors', async () => {
		const renderer = await renderScreen('token-1', 'dark')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})
})
