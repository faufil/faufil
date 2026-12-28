import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text, TextInput, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { FeedbackSection } from './FeedbackSection'

const mockSubmitFn = jest.fn(() => Promise.resolve({ id: 'feedback-1' }))

// Same hoisting constraint as this app's other trpc mocks — only `mock`-prefixed outer
// bindings are reachable from inside jest.mock().
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		feedback: {
			submit: { mutationOptions: (opts: object) => ({ mutationFn: mockSubmitFn, ...opts }) },
		},
	}),
}))

// Deterministic and fast — same precedent as ProfileScreen.test-harness.tsx's own mock
// of this module.
jest.mock('../lib/diagnostic-log', () => ({
	exportDiagnosticLog: jest.fn(() => Promise.resolve('log')),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null
let activeQueryClient: QueryClient | null = null

beforeEach(() => {
	mockSubmitFn.mockClear()
})

afterEach(async () => {
	if (activeRenderer) {
		const renderer = activeRenderer
		await act(async () => renderer.unmount())
	}
	// Otherwise a settled mutation's cache entry keeps a timer alive and Jest never
	// exits — same cleanup DeleteAccountSheet's own test file does.
	activeQueryClient?.clear()
	activeRenderer = null
	activeQueryClient = null
	__resetLiaisonForTests()
})

async function renderSection(scheme?: ColorScheme) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	activeQueryClient = queryClient
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(
						QueryClientProvider,
						{ client: queryClient },
						createElement(FeedbackSection, {
							operationId: 'op-1',
							organizationId: 'org-1',
							reportedRoute: 'Map',
						}),
					),
				),
			),
		)
	})
	activeRenderer = renderer
	return { renderer }
}

function findTexts(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.filter((child): child is string => typeof child === 'string')
}

function sendButton(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.find((el) => el.findAllByType(Text).some((t) => t.props.children === 'Envoyer'))
}

async function typeBody(renderer: TestRenderer.ReactTestRenderer, value: string) {
	await act(() => {
		renderer.root.findByType(TextInput).props.onChangeText(value)
	})
}

// `feedback.submit` used to fire with no offline guard at all: react-query's
// default `networkMode: 'online'` pauses a mutation fired with no transport rather than
// failing it, so the send button spun ("Envoi…") forever while the Liaison was down.
describe('FeedbackSection offline', () => {
	it('shows a readable message and never calls feedback.submit while the Liaison is lost', async () => {
		recordTransport(false)
		const { renderer } = await renderSection()
		await typeBody(renderer, 'Un bug rencontré sur le terrain')

		await act(async () => {
			sendButton(renderer)?.props.onPress()
			await Promise.resolve()
		})

		expect(mockSubmitFn).not.toHaveBeenCalled()
		expect(findTexts(renderer)).toContain(
			'Aucune connexion au serveur pour l’instant. Réessayez une fois la Liaison rétablie.',
		)
	})

	it('submits normally once the Liaison is established', async () => {
		const { renderer } = await renderSection()
		await typeBody(renderer, 'Un bug rencontré sur le terrain')

		await act(async () => {
			sendButton(renderer)?.props.onPress()
			await Promise.resolve()
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(mockSubmitFn).toHaveBeenCalled()
		expect(findTexts(renderer)).toContain('Merci ! Votre retour a été envoyé.')
	})

	it('shows a distinct message when the server refuses the submission', async () => {
		mockSubmitFn.mockImplementationOnce(() =>
			Promise.reject({ data: { httpStatus: 403, code: 'FORBIDDEN' } }),
		)
		const { renderer } = await renderSection()
		await typeBody(renderer, 'Un bug rencontré sur le terrain')

		await act(async () => {
			sendButton(renderer)?.props.onPress()
			await Promise.resolve()
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(findTexts(renderer)).toContain('L’envoi a échoué. Réessayez.')
	})
})

describe('FeedbackSection, dark theme', () => {
	it('paints only dark colors', async () => {
		const renderer = (await renderSection('dark')).renderer
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})
})
