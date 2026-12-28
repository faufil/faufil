import { RESET_PASSWORD_UNIVERSAL_LINK } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { ScrollView, TextInput } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { ServerProfile } from '../lib/server-profile'
import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { ForgotPasswordScreen } from './ForgotPasswordScreen'

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)

// Same reasoning as LoginScreen.test.tsx — LanguagePicker's own
// behavior is covered by LanguagePicker.test.tsx.
jest.mock('../components/LanguagePicker', () => ({
	LanguagePicker: () => null,
}))

const mockedAuthClient = {
	requestPasswordReset: jest.fn(),
}

jest.mock('../lib/auth-client', () => ({
	useAuthClient: () => mockedAuthClient,
}))

const mockedProfile: ServerProfile = {
	id: 'local',
	label: 'Local',
	apiUrl: 'http://localhost:3002',
	requestOrigin: 'http://localhost:5173',
	mapStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
}

jest.mock('../lib/server-profile', () => ({
	useServerProfile: () => ({
		profile: mockedProfile,
		availableProfiles: [mockedProfile],
		offgridAddress: '',
		setProfile: jest.fn(),
	}),
}))

const mockGoBack = jest.fn()

// A successful submit schedules a real resend-cooldown timer
// (RESEND_COOLDOWN_MS). Left un-mounted, it outlives its own test and fires
// against a torn-down environment; unmounting after every test lets its
// cleanup (`clearTimeout`) run instead.
let currentRenderer: TestRenderer.ReactTestRenderer | undefined

beforeEach(() => {
	jest.clearAllMocks()
	mockedAuthClient.requestPasswordReset.mockResolvedValue({ data: { status: true }, error: null })
})

afterEach(() => {
	act(() => {
		currentRenderer?.unmount()
	})
	currentRenderer = undefined
})

async function renderScreen(email?: string, scheme?: ColorScheme) {
	const i18n = createI18nInstance('fr')
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				<I18nextProvider i18n={i18n}>
					<ForgotPasswordScreen
						navigation={{ goBack: mockGoBack }}
						route={{ params: email ? { email } : undefined }}
					/>
				</I18nextProvider>,
			),
		)
	})
	currentRenderer = renderer
	return renderer
}

async function submitEmail(renderer: TestRenderer.ReactTestRenderer, email: string) {
	const [emailInput] = renderer.root.findAllByType(TextInput)
	act(() => {
		emailInput.props.onChangeText(email)
	})
	const submitButton = renderer.root.findByProps({
		accessibilityLabel: 'Envoyer le lien de réinitialisation',
	})
	await act(async () => {
		await submitButton.props.onPress()
	})
}

describe('ForgotPasswordScreen', () => {
	// This screen used to drop the app's visual identity entirely (no
	// header, no logo, a white card on a beige page) at the most anxious moment
	// of the flow. It must carry the same banner as LoginScreen.
	it('carries the same wordmark and tagline banner as the login screen', async () => {
		const renderer = await renderScreen()

		const json = JSON.stringify(renderer.toJSON())
		expect(json).toContain('"accessibilityLabel":"Faufil"')
		expect(json).toContain('Terrain')
	})

	// "App Terrain" is the internal codename, never a
	// string shown to a tester. This screen was the last of the four entry screens
	// to still say it, having been missed in the original sweep.
	it('never shows the internal "App Terrain" codename', async () => {
		const renderer = await renderScreen()

		const json = JSON.stringify(renderer.toJSON())
		expect(json).not.toContain('App Terrain')
	})

	it('pre-fills the email already typed on the login screen', async () => {
		const renderer = await renderScreen('field@example.test')

		const [emailInput] = renderer.root.findAllByType(TextInput)
		expect(emailInput.props.value).toBe('field@example.test')

		const submitButton = renderer.root.findByProps({
			accessibilityLabel: 'Envoyer le lien de réinitialisation',
		})
		await act(async () => {
			await submitButton.props.onPress()
		})
		expect(mockedAuthClient.requestPasswordReset).toHaveBeenCalledWith({
			email: 'field@example.test',
			redirectTo: RESET_PASSWORD_UNIVERSAL_LINK,
		})
	})

	it('requests a reset link pointed at the verified App Terrain address and shows the confirmation text', async () => {
		const renderer = await renderScreen()
		await submitEmail(renderer, 'field@example.test')

		expect(mockedAuthClient.requestPasswordReset).toHaveBeenCalledWith({
			email: 'field@example.test',
			redirectTo: RESET_PASSWORD_UNIVERSAL_LINK,
		})
		expect(JSON.stringify(renderer.toJSON())).toContain(
			'Si un compte existe pour cet email, un lien de réinitialisation vient d’être envoyé.',
		)
	})

	it('lets the user go back to login without submitting anything', async () => {
		const renderer = await renderScreen()
		const backButton = renderer.root.findByProps({ accessibilityLabel: 'Retour à la connexion' })
		await act(async () => {
			backButton.props.onPress()
		})
		expect(mockGoBack).toHaveBeenCalled()
		expect(mockedAuthClient.requestPasswordReset).not.toHaveBeenCalled()
	})

	it('disables the submit button until an email is entered', async () => {
		const renderer = await renderScreen()
		const submitButton = renderer.root.findByProps({
			accessibilityLabel: 'Envoyer le lien de réinitialisation',
		})
		expect(submitButton.props.disabled).toBe(true)
	})

	it('still offers a way back to login after the link has been sent', async () => {
		const renderer = await renderScreen()
		await submitEmail(renderer, 'field@example.test')

		const backButton = renderer.root.findByProps({ accessibilityLabel: 'Retour à la connexion' })
		await act(async () => {
			backButton.props.onPress()
		})
		expect(mockGoBack).toHaveBeenCalled()
	})

	// D2-D4 — the anti-enumeration confirmation used to say nothing beyond
	// the generic "if an account exists" line: no reminder of what was typed, no
	// nudge to check spam, no way to try again short of leaving the screen.
	it('reminds the address that was submitted and invites checking spam', async () => {
		const renderer = await renderScreen()
		await submitEmail(renderer, 'field@example.test')

		const json = JSON.stringify(renderer.toJSON())
		expect(json).toContain('Envoyé à field@example.test.')
		expect(json).toContain('Pensez à vérifier vos courriers indésirables.')
	})

	// Fixed this same overlap on LoginScreen (KeyboardAvoidingView +
	// ScrollView): a keyboard open plus a taller card (banner, confirmation
	// lines, resend button, cooldown hint) can put "Retour à la connexion"
	// under the keyboard with no way to reach it. This screen grew the same
	// tall banner and even more content once sent, so it needs the same fix.
	it('keeps "Retour à la connexion" reachable inside the scrollable body once the link has been sent', async () => {
		const renderer = await renderScreen()
		await submitEmail(renderer, 'field@example.test')

		const scrollView = renderer.root.findByType(ScrollView)
		expect(() =>
			scrollView.findByProps({ accessibilityLabel: 'Retour à la connexion' }),
		).not.toThrow()
	})

	// Same transport-failure regression as LoginScreen.test.tsx: a
	// rejection escaping `authClient.requestPasswordReset` (offline, timed out)
	// used to leave the submit button `disabled: true` forever, with `sent` never
	// flipping and no error shown — there was no way back short of leaving the
	// screen.
	it('shows a server-unreachable error and re-enables the button when the request never reaches the server', async () => {
		mockedAuthClient.requestPasswordReset.mockRejectedValue(new Error('Network request failed'))
		const renderer = await renderScreen()
		await submitEmail(renderer, 'field@example.test')

		const tree = JSON.stringify(renderer.toJSON())
		expect(tree).toContain('localhost:3002')
		expect(tree).not.toContain('Si un compte existe pour cet email')

		const submitButton = renderer.root.findByProps({
			accessibilityLabel: 'Envoyer le lien de réinitialisation',
		})
		expect(submitButton.props.disabled).toBe(false)
	})

	// Same failure mode, but on the resend path — the one recovery affordance
	// this PR adds must survive a failed retry too.
	it('shows a server-unreachable error and re-enables resend when a retry never reaches the server', async () => {
		jest.useFakeTimers()
		const renderer = await renderScreen()
		await submitEmail(renderer, 'field@example.test')

		mockedAuthClient.requestPasswordReset.mockRejectedValue(new Error('Network request failed'))
		await act(async () => {
			jest.advanceTimersByTime(30_000)
		})
		const resendButton = renderer.root.findByProps({ accessibilityLabel: 'Renvoyer le lien' })
		await act(async () => {
			await resendButton.props.onPress()
		})
		jest.useRealTimers()

		const tree = JSON.stringify(renderer.toJSON())
		expect(tree).toContain('localhost:3002')
		expect(
			renderer.root.findByProps({ accessibilityLabel: 'Renvoyer le lien' }).props.disabled,
		).toBe(false)
	})

	describe('resend, rate-limited', () => {
		beforeEach(() => {
			jest.useFakeTimers()
		})

		afterEach(() => {
			jest.useRealTimers()
		})

		it('disables the resend button right after sending, and re-enables it once the cooldown elapses', async () => {
			const renderer = await renderScreen()
			await submitEmail(renderer, 'field@example.test')

			const resendButton = renderer.root.findByProps({ accessibilityLabel: 'Renvoyer le lien' })
			expect(resendButton.props.disabled).toBe(true)

			await act(async () => {
				jest.advanceTimersByTime(30_000)
			})

			expect(
				renderer.root.findByProps({ accessibilityLabel: 'Renvoyer le lien' }).props.disabled,
			).toBe(false)
		})

		it('sends another reset request when pressed after the cooldown', async () => {
			const renderer = await renderScreen()
			await submitEmail(renderer, 'field@example.test')
			await act(async () => {
				jest.advanceTimersByTime(30_000)
			})

			const resendButton = renderer.root.findByProps({ accessibilityLabel: 'Renvoyer le lien' })
			await act(async () => {
				await resendButton.props.onPress()
			})

			expect(mockedAuthClient.requestPasswordReset).toHaveBeenCalledTimes(2)
			expect(mockedAuthClient.requestPasswordReset).toHaveBeenLastCalledWith({
				email: 'field@example.test',
				redirectTo: RESET_PASSWORD_UNIVERSAL_LINK,
			})
		})
	})
})

describe('ForgotPasswordScreen, dark theme', () => {
	it('paints only dark colors', async () => {
		const renderer = await renderScreen(undefined, 'dark')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})
})
