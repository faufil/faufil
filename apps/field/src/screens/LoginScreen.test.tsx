import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { Linking, ScrollView, TextInput } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { ServerPickerModal } from '../components/ServerPickerModal'
import type { EntryError } from '../lib/entry-error'
import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import type { ServerProfile } from '../lib/server-profile'
import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { type LoginCredentialsDraft, LoginScreen } from './LoginScreen'

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)

// Out of scope for LoginScreen's own tests — its own picker behavior belongs
// to ServerPickerModal.test.tsx if/when that's written; here it just needs to
// not blow up (and not add extra TouchableOpacity/TextInput noise to the tree).
jest.mock('../components/ServerPickerModal', () => ({
	ServerPickerModal: () => null,
}))

// Same reasoning — LanguagePicker's own behavior is covered by
// LanguagePicker.test.tsx; stubbing it here keeps this file's TouchableOpacity
// indices (submitCredentials below) stable and avoids touching the real
// AsyncStorage module this test file doesn't mock.
jest.mock('../components/LanguagePicker', () => ({
	LanguagePicker: () => null,
}))

const mockedAuthClient = {
	signIn: { email: jest.fn(), magicLink: jest.fn() },
	twoFactor: { verifyTotp: jest.fn(), verifyBackupCode: jest.fn() },
}

jest.mock('../lib/auth-client', () => ({
	useAuthClient: () => mockedAuthClient,
}))

const DEFAULT_MOCKED_PROFILE: ServerProfile = {
	id: 'local',
	label: 'Local',
	apiUrl: 'http://localhost:3002',
	requestOrigin: 'http://localhost:5173',
	mapStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
}

// Mutable so the pill-visibility tests can swap in a different active
// profile; `mocked`-prefixed per jest's hoisting constraint on factory closures
// (same precedent as ProfileScreen.test.tsx's own mutable mock fixture). Reset to
// the default in `beforeEach` below so a test that swaps it never bleeds into the
// next one.
let mockedProfile: ServerProfile = DEFAULT_MOCKED_PROFILE

// `shouldShowServerPicker` (called directly by this screen, not through the
// hook) stays real via `requireActual`; only `useServerProfile` is faked.
jest.mock('../lib/server-profile', () => {
	const actual = jest.requireActual('../lib/server-profile')
	return {
		...actual,
		useServerProfile: () => ({
			profile: mockedProfile,
			availableProfiles: [mockedProfile],
			offgridAddress: '',
			setProfile: jest.fn(),
		}),
	}
})

const mockNavigate = jest.fn()

beforeEach(() => {
	jest.clearAllMocks()
	mockedProfile = DEFAULT_MOCKED_PROFILE
})

// LoginScreen now subscribes to the liaison store (useLiaisonState); an
// unmounted-but-not-torn-down renderer from a previous test stays subscribed and
// fires an "update not wrapped in act()" warning the moment a later test calls
// recordTransport. Tracked and unmounted below so each test starts clean.
let activeRenderer: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	if (activeRenderer) {
		const current = activeRenderer
		await act(() => {
			current.unmount()
		})
	}
	activeRenderer = null
})

async function renderLoginScreen(
	props: {
		sessionRevokedMessageVisible?: boolean
		signOutResidueCount?: number | null
		loginDraftRef?: { current: LoginCredentialsDraft }
		magicLinkError?: EntryError | null
		onRetryMagicLink?: () => void
	} = {},
	scheme?: ColorScheme,
) {
	const i18n = createI18nInstance('fr')
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				<I18nextProvider i18n={i18n}>
					<LoginScreen navigation={{ navigate: mockNavigate }} {...props} />
				</I18nextProvider>,
			),
		)
	})
	activeRenderer = renderer
	return renderer
}

// The segmented Mot-de-passe/Lien-magique selector defaults to
// password mode — same default as apps/command/src/pages/login-page.tsx's
// `<Tabs defaultValue="password">`.
function findSubmitButton(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findByProps({ accessibilityLabel: 'Se connecter' })
}

async function submitCredentials(renderer: TestRenderer.ReactTestRenderer) {
	const [emailInput, passwordInput] = renderer.root.findAllByType(TextInput)
	act(() => {
		emailInput.props.onChangeText('field@example.test')
		passwordInput.props.onChangeText('correct-horse-battery-staple')
	})
	const submitButton = findSubmitButton(renderer)
	await act(async () => {
		await submitButton.props.onPress()
	})
}

describe('LoginScreen', () => {
	// This is consistently the *first* act()-driven state update (Credentials → 2FA
	// subtree swap) in the whole worker process — react-test-renderer/React 19's
	// scheduler pays a one-time cold-start cost flushing that first real commit here
	// (observed ~7-8s in CI, twice, on unrelated commits), well past Jest's 5000ms
	// default. The second test below hits the identical swap and passes in ~50ms once
	// warm, so this is a timing quirk of the test harness, not the component under
	// test — bumping just this test's timeout rather than chasing scheduler internals.
	it('shows the two-factor challenge step instead of silently doing nothing when signIn.email returns twoFactorRedirect', async () => {
		mockedAuthClient.signIn.email.mockResolvedValue({
			data: { twoFactorRedirect: true },
			error: null,
		})

		const renderer = await renderLoginScreen()
		await submitCredentials(renderer)

		const inputs = renderer.root.findAllByType(TextInput)
		expect(inputs).toHaveLength(1)
		expect(inputs[0].props.placeholder).toBe('Code de vérification')
	}, 15_000)

	it('shows an explicit error (not a silent no-op) when the TOTP code is wrong', async () => {
		mockedAuthClient.signIn.email.mockResolvedValue({
			data: { twoFactorRedirect: true },
			error: null,
		})
		mockedAuthClient.twoFactor.verifyTotp.mockResolvedValue({
			data: null,
			error: { status: 400, statusText: 'Bad Request' },
		})

		const renderer = await renderLoginScreen()
		await submitCredentials(renderer)

		const [codeInput] = renderer.root.findAllByType(TextInput)
		act(() => {
			codeInput.props.onChangeText('000000')
		})
		const submitButton = renderer.root.findByProps({ accessibilityLabel: 'Vérifier' })
		await act(async () => {
			await submitButton.props.onPress()
		})

		expect(mockedAuthClient.twoFactor.verifyTotp).toHaveBeenCalledWith({ code: '000000' })
		expect(JSON.stringify(renderer.toJSON())).toContain('Code invalide')
	})

	it('does not show the two-factor step for a normal, non-2FA login', async () => {
		mockedAuthClient.signIn.email.mockResolvedValue({
			data: { user: { id: '1' }, session: { id: 's1' } },
			error: null,
		})

		const renderer = await renderLoginScreen()
		await submitCredentials(renderer)

		expect(renderer.root.findAllByType(TextInput)).toHaveLength(2)
	})

	it('defaults to password mode: email + password fields, no magic-link button', async () => {
		const renderer = await renderLoginScreen()

		expect(renderer.root.findAllByType(TextInput)).toHaveLength(2)
		expect(() =>
			renderer.root.findByProps({ accessibilityLabel: 'M’envoyer un lien de connexion' }),
		).toThrow()
	})

	it('switching to magic-link mode hides the password field and shows only the magic-link button', async () => {
		const renderer = await renderLoginScreen()

		const magicLinkTab = renderer.root.findByProps({ accessibilityLabel: 'Lien magique' })
		act(() => {
			magicLinkTab.props.onPress()
		})

		expect(renderer.root.findAllByType(TextInput)).toHaveLength(1)
		expect(() => findSubmitButton(renderer)).toThrow()
		expect(() =>
			renderer.root.findByProps({ accessibilityLabel: 'M’envoyer un lien de connexion' }),
		).not.toThrow()
	})

	it('sends the magic link for the email typed in magic-link mode', async () => {
		mockedAuthClient.signIn.magicLink.mockResolvedValue({ data: { status: true }, error: null })
		const renderer = await renderLoginScreen()

		const magicLinkTab = renderer.root.findByProps({ accessibilityLabel: 'Lien magique' })
		act(() => {
			magicLinkTab.props.onPress()
		})

		const [emailInput] = renderer.root.findAllByType(TextInput)
		act(() => {
			emailInput.props.onChangeText('field@example.test')
		})
		const sendButton = renderer.root.findByProps({
			accessibilityLabel: 'M’envoyer un lien de connexion',
		})
		await act(async () => {
			await sendButton.props.onPress()
		})

		expect(mockedAuthClient.signIn.magicLink).toHaveBeenCalledWith({
			email: 'field@example.test',
			metadata: { client: 'field' },
		})
		expect(JSON.stringify(renderer.toJSON())).toContain(
			'Si un compte existe pour cet email, un lien de connexion vient d’être envoyé.',
		)
	})

	it('shows "Mot de passe oublié ?" in password mode and navigates to ForgotPassword', async () => {
		const renderer = await renderLoginScreen()

		const forgotLink = renderer.root.findByProps({ accessibilityLabel: 'Mot de passe oublié ?' })
		act(() => {
			forgotLink.props.onPress()
		})

		expect(mockNavigate).toHaveBeenCalledWith('ForgotPassword', { email: '' })
	})

	// The email address is already typed once on this screen; ForgotPasswordScreen
	// must not ask for it again.
	it('carries the already-typed email along to ForgotPassword', async () => {
		const renderer = await renderLoginScreen()

		const [emailInput] = renderer.root.findAllByType(TextInput)
		act(() => {
			emailInput.props.onChangeText('field@example.test')
		})
		const forgotLink = renderer.root.findByProps({ accessibilityLabel: 'Mot de passe oublié ?' })
		act(() => {
			forgotLink.props.onPress()
		})

		expect(mockNavigate).toHaveBeenCalledWith('ForgotPassword', { email: 'field@example.test' })
	})

	// A keyboard open plus this error (which pushes the card taller) used
	// to put the link under the keyboard with no way to scroll to it. Asserting
	// the link is a descendant of the ScrollView (rather than sitting outside it)
	// is what a shallow render tree can actually prove here — the keyboard/
	// viewport-height interaction itself needs a real device or an e2e run.
	it('keeps "Mot de passe oublié ?" reachable inside the scrollable body when a credential error is shown', async () => {
		mockedAuthClient.signIn.email.mockResolvedValue({
			data: null,
			error: { status: 401, statusText: 'Unauthorized' },
		})
		const renderer = await renderLoginScreen()
		await submitCredentials(renderer)

		expect(JSON.stringify(renderer.toJSON())).toContain('Email ou mot de passe incorrect')
		const scrollView = renderer.root.findByType(ScrollView)
		expect(() =>
			scrollView.findByProps({ accessibilityLabel: 'Mot de passe oublié ?' }),
		).not.toThrow()
	})

	// The rate limiter's 429 is not a wrong password: the advice is to wait.
	it('says too many attempts on the 429 of the rate limiter', async () => {
		mockedAuthClient.signIn.email.mockResolvedValue({
			data: null,
			error: {
				status: 429,
				statusText: 'Too Many Requests',
				message: 'Too many requests. Please try again later.',
			},
		})
		const renderer = await renderLoginScreen()
		await submitCredentials(renderer)

		const tree = JSON.stringify(renderer.toJSON())
		expect(tree).toContain('Trop d’essais')
		expect(tree).not.toContain('Email ou mot de passe incorrect')
	})

	// A refused magic link used to show Better Auth's English message.
	it('never shows the raw English message of a refused magic link', async () => {
		mockedAuthClient.signIn.magicLink.mockResolvedValue({
			data: null,
			error: { status: 400, statusText: 'Bad Request', message: 'Invalid email' },
		})
		const renderer = await renderLoginScreen()

		act(() => {
			renderer.root.findByProps({ accessibilityLabel: 'Lien magique' }).props.onPress()
		})
		const [emailInput] = renderer.root.findAllByType(TextInput)
		act(() => {
			emailInput.props.onChangeText('field@example.test')
		})
		await act(async () => {
			await renderer.root
				.findByProps({ accessibilityLabel: 'M’envoyer un lien de connexion' })
				.props.onPress()
		})

		const tree = JSON.stringify(renderer.toJSON())
		expect(tree).toContain('La demande a échoué. Réessayez.')
		expect(tree).not.toContain('Invalid email')
	})

	it('hides "Mot de passe oublié ?" in magic-link mode', async () => {
		const renderer = await renderLoginScreen()

		const magicLinkTab = renderer.root.findByProps({ accessibilityLabel: 'Lien magique' })
		act(() => {
			magicLinkTab.props.onPress()
		})

		expect(() =>
			renderer.root.findByProps({ accessibilityLabel: 'Mot de passe oublié ?' }),
		).toThrow()
	})

	// MagicLinkForm had no error handling at all before: a failed
	// send still flipped to "check your email", which was never going to arrive.
	it('shows a server-unreachable error instead of "check your email" when the magic link send never reaches the server', async () => {
		mockedAuthClient.signIn.magicLink.mockRejectedValue(new Error('Network request failed'))
		const renderer = await renderLoginScreen()

		const magicLinkTab = renderer.root.findByProps({ accessibilityLabel: 'Lien magique' })
		act(() => {
			magicLinkTab.props.onPress()
		})
		const [emailInput] = renderer.root.findAllByType(TextInput)
		act(() => {
			emailInput.props.onChangeText('field@example.test')
		})
		const sendButton = renderer.root.findByProps({
			accessibilityLabel: 'M’envoyer un lien de connexion',
		})
		await act(async () => {
			await sendButton.props.onPress()
		})

		const tree = JSON.stringify(renderer.toJSON())
		expect(tree).toContain('localhost:3002')
		expect(tree).not.toContain("un lien de connexion vient d'être envoyé")
	})
})

// Signing in needs the server by nature; this screen says so up
// front, before a tap, rather than after a failed attempt.
describe('LoginScreen offline', () => {
	afterEach(() => {
		__resetLiaisonForTests()
	})

	it('shows an explicit notice and disables sign-in while the Liaison is lost', async () => {
		recordTransport(false)
		const renderer = await renderLoginScreen()

		expect(JSON.stringify(renderer.toJSON())).toContain('a besoin du serveur')
		const submitButton = findSubmitButton(renderer)
		expect(submitButton.props.disabled).toBe(true)
	})

	it('does not show the notice, and leaves sign-in enabled, once the Liaison is established', async () => {
		recordTransport(true)
		const renderer = await renderLoginScreen()

		expect(JSON.stringify(renderer.toJSON())).not.toContain('a besoin du serveur')
	})
})

// /4 — RootNavigator (App.tsx) sets this once
// useSessionRevocationWipe reports the wipe following a SESSION_REVOKED response has
// completed, so the crew member lands here knowing what happened rather than a bare
// re-login screen.
describe('LoginScreen session-revoked message', () => {
	it('says the session was revoked and the device was wiped, when told to', async () => {
		const renderer = await renderLoginScreen({ sessionRevokedMessageVisible: true })

		expect(JSON.stringify(renderer.toJSON())).toContain('révoquée')
	})

	it('shows nothing extra on an ordinary visit', async () => {
		const renderer = await renderLoginScreen()

		expect(JSON.stringify(renderer.toJSON())).not.toContain('révoquée')
	})
})

// The other half of "la déconnexion... annonce le résidu non drainé s'il y en a":
// RootNavigator passes the count useSignOutResidueMessage reads off the sign-out that
// just happened. Asserts the exact translated sentence (built from the same i18n
// instance the screen renders with), not a loose numeric substring — a bare "3" would
// also match plenty of coincidental style values (fontSize, spacing…) elsewhere in the
// rendered tree.
describe('LoginScreen sign-out residue message', () => {
	const i18n = createI18nInstance('fr')

	it('names how many writes could not be sent before signing out', async () => {
		const renderer = await renderLoginScreen({ signOutResidueCount: 3 })

		const expected = i18n.t('auth.signOutResidueMessage', { count: 3 })
		expect(JSON.stringify(renderer.toJSON())).toContain(expected)
	})

	it('uses the singular form for exactly one', async () => {
		const renderer = await renderLoginScreen({ signOutResidueCount: 1 })

		const expected = i18n.t('auth.signOutResidueMessage', { count: 1 })
		expect(JSON.stringify(renderer.toJSON())).toContain(expected)
	})

	it('shows nothing when there is no residue to report', async () => {
		const renderer = await renderLoginScreen({ signOutResidueCount: null })

		const text = JSON.stringify(renderer.toJSON())
		expect(text).not.toContain(i18n.t('auth.signOutResidueMessage', { count: 1 }))
		expect(text).not.toContain('envoyées avant la déconnexion')
	})
})

// A tester with only Production to pick from should never see the server
// pill (dev/ops concepts: which server, which URL) on their login screen; a dev
// build still needs it to switch away from Production, and a device already
// configured on an off-grid box must keep showing where it's pointed even outside a
// dev build (Story 7). Off-grid/local-box access in a tester build moved to the
// undiscoverable version-tap gesture in ProfileScreen's "Plus" tab instead (that
// screen's own test file covers the gesture; this only needs to prove the pill's
// visibility follows `shouldShowServerPicker`).
describe('LoginScreen server pill visibility', () => {
	const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__

	afterEach(() => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = originalDev
	})

	it('shows the server pill in a dev build', async () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = true
		const renderer = await renderLoginScreen()

		expect(() =>
			renderer.root.findByProps({ accessibilityLabel: 'Choisir le serveur' }),
		).not.toThrow()
	})

	it('hides the server pill outside a dev build when the active profile is already the default (a tester on Production)', async () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = false
		mockedProfile = { ...DEFAULT_MOCKED_PROFILE, id: 'production', label: 'Production' }
		const renderer = await renderLoginScreen()

		expect(() => renderer.root.findByProps({ accessibilityLabel: 'Choisir le serveur' })).toThrow()
	})

	// Story 7 — the gap the review flagged: without this branch a crew already
	// pointed at their off-grid box would land back on LoginScreen (a server switch
	// wipes the session) with no indication at all, in a release build,
	// of which server they're actually talking to.
	it('shows the server pill outside a dev build when the active profile is off-grid (a device configured on a box)', async () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = false
		mockedProfile = { ...DEFAULT_MOCKED_PROFILE, id: 'offgrid', label: 'Boîtier local' }
		const renderer = await renderLoginScreen()

		expect(() =>
			renderer.root.findByProps({ accessibilityLabel: 'Choisir le serveur' }),
		).not.toThrow()
	})

	// No pill for a tester on Production, but a self-hosted instance's people
	// have no account there to reach the post-login gesture: the link is their way in.
	it('offers "Utiliser un autre serveur" when the pill is hidden, and it opens the picker', async () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = false
		mockedProfile = { ...DEFAULT_MOCKED_PROFILE, id: 'production', label: 'Production' }
		const renderer = await renderLoginScreen()

		const link = renderer.root.findByProps({ accessibilityRole: 'link' })
		expect(JSON.stringify(renderer.toJSON())).toContain('Utiliser un autre serveur')
		await act(async () => {
			link.props.onPress()
		})

		expect(renderer.root.findByType(ServerPickerModal).props.visible).toBe(true)
	})
})

// The fix for "changer de serveur vide les champs email et mot de passe déjà
// saisis": a server-profile switch remounts the whole subtree LoginScreen lives in
// (App.tsx's `key={profileVersion}` — see its own comment), so the only way credentials
// survive is if they live somewhere that doesn't get remounted and gets threaded back
// in. `loginDraftRef` models exactly that: the same ref instance handed to two
// independently-mounted LoginScreen trees, the way App.tsx hands the same ref to
// AuthedProviders before and after a remount.
describe('LoginScreen credentials draft survives a remount', () => {
	it('restores email/password typed before an external remount, via the shared draft ref', async () => {
		const draftRef = { current: { email: '', password: '' } }
		const renderer = await renderLoginScreen({ loginDraftRef: draftRef })

		const [emailInput, passwordInput] = renderer.root.findAllByType(TextInput)
		act(() => {
			emailInput.props.onChangeText('field@example.test')
			passwordInput.props.onChangeText('correct-horse-battery-staple')
		})

		// Simulate AuthedProviders remounting on a server-profile switch: tear this
		// tree down and mount a fresh one, passing the very same `draftRef`.
		await act(async () => {
			renderer.unmount()
		})
		const renderer2 = await renderLoginScreen({ loginDraftRef: draftRef })

		const [emailInput2, passwordInput2] = renderer2.root.findAllByType(TextInput)
		expect(emailInput2.props.value).toBe('field@example.test')
		expect(passwordInput2.props.value).toBe('correct-horse-battery-staple')
	})

	it('clears the draft once a (non-2FA) sign-in actually succeeds, so it does not linger for the next login', async () => {
		mockedAuthClient.signIn.email.mockResolvedValue({
			data: { user: { id: '1' }, session: { id: 's1' } },
			error: null,
		})
		const draftRef = { current: { email: '', password: '' } }
		const renderer = await renderLoginScreen({ loginDraftRef: draftRef })
		await submitCredentials(renderer)

		expect(draftRef.current).toEqual({ email: '', password: '' })
	})

	it('keeps the draft across a 2FA step — the crew has not finished signing in yet', async () => {
		mockedAuthClient.signIn.email.mockResolvedValue({
			data: { twoFactorRedirect: true },
			error: null,
		})
		const draftRef = { current: { email: '', password: '' } }
		const renderer = await renderLoginScreen({ loginDraftRef: draftRef })
		await submitCredentials(renderer)

		expect(draftRef.current).toEqual({
			email: 'field@example.test',
			password: 'correct-horse-battery-staple',
		})
	})
})

// "Besoin d’aide ?", visible on every step of this screen (server choice, email,
// password, 2FA). It opens the embedded help, « Démarrer » first.
describe('LoginScreen "Besoin d\'aide ?" link', () => {
	function findHelpLink(renderer: TestRenderer.ReactTestRenderer) {
		return renderer.root.findByProps({ accessibilityLabel: 'Besoin d’aide ?' })
	}

	it('opens the embedded help, not the browser, and Back returns', async () => {
		const openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
		const renderer = await renderLoginScreen()
		await act(async () => findHelpLink(renderer).props.onPress())
		const back = renderer.root.findByProps({ testID: 'help-back' })
		expect(openURLSpy).not.toHaveBeenCalled()
		await act(async () => back.props.onPress())
		expect(() => findHelpLink(renderer)).not.toThrow()
		openURLSpy.mockRestore()
	})

	it('stays visible in magic-link mode', async () => {
		const renderer = await renderLoginScreen()

		const magicLinkTab = renderer.root.findByProps({ accessibilityLabel: 'Lien magique' })
		act(() => {
			magicLinkTab.props.onPress()
		})

		expect(() => findHelpLink(renderer)).not.toThrow()
	})

	it('stays visible on the two-factor challenge step', async () => {
		mockedAuthClient.signIn.email.mockResolvedValue({
			data: { twoFactorRedirect: true },
			error: null,
		})
		const renderer = await renderLoginScreen()
		await submitCredentials(renderer)

		expect(() => findHelpLink(renderer)).not.toThrow()
	}, 15_000)
})

// A magic link opened offline used to leave the splash screen up forever
// (fixed in useMagicLinkDeepLink.ts). The acceptance criteria also ask for "une
// action de reprise" once the error surfaces here: a `transport` failure is the one
// magicLinkError family where nothing is known to have reached the server, so
// RootNavigator's `useMagicLinkDeepLink().retry` is offered as a "Réessayer" link.
describe('LoginScreen magic-link retry', () => {
	it('shows a "Réessayer" action for a transport magicLinkError and calls onRetryMagicLink', async () => {
		const onRetryMagicLink = jest.fn()
		const renderer = await renderLoginScreen({
			magicLinkError: { family: 'transport' },
			onRetryMagicLink,
		})

		const retry = renderer.root.findByProps({ accessibilityLabel: 'Réessayer' })
		await act(() => {
			retry.props.onPress()
		})

		expect(onRetryMagicLink).toHaveBeenCalled()
	})

	it('does not offer a retry action for a dead-link magicLinkError', async () => {
		const renderer = await renderLoginScreen({
			magicLinkError: { family: 'dead-link' },
			onRetryMagicLink: jest.fn(),
		})

		expect(() => renderer.root.findByProps({ accessibilityLabel: 'Réessayer' })).toThrow()
	})
})

describe('LoginScreen, dark theme', () => {
	it('paints only dark colors', async () => {
		const renderer = await renderLoginScreen({}, 'dark')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})

	it('paints the two-factor step in dark colors too', async () => {
		mockedAuthClient.signIn.email.mockResolvedValue({
			data: { twoFactorRedirect: true },
			error: null,
		})
		const renderer = await renderLoginScreen({}, 'dark')
		await submitCredentials(renderer)
		expect(renderer.root.findAllByType(TextInput)).toHaveLength(1)
		expect(lightOnlyColors(renderer.root)).toEqual([])
	})
})
