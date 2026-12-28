import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text, TextInput, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { DeleteAccountSheet } from './DeleteAccountSheet'

const mockDeleteFn = jest.fn()

// Same hoisting constraint as this app's other trpc mocks — only `mock`-prefixed outer
// bindings are reachable from inside jest.mock(). The real `onSuccess`/`onError` are
// forwarded so the sheet's own reactions are what get exercised.
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		account: {
			deleteMyAccount: {
				mutationOptions: (opts: object) => ({ mutationFn: mockDeleteFn, ...opts }),
			},
		},
	}),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null
let activeQueryClient: QueryClient | null = null

afterEach(async () => {
	if (activeRenderer) {
		const renderer = activeRenderer
		await act(async () => renderer.unmount())
	}
	// Otherwise a settled mutation's cache entry keeps a timer alive and Jest never
	// exits — same cleanup the other sheet tests in this app do.
	activeQueryClient?.clear()
	activeRenderer = null
	activeQueryClient = null
	mockDeleteFn.mockReset()
	__resetLiaisonForTests()
})

async function renderSheet(
	overrides: { onDeleted?: () => void; onClose?: () => void; scheme?: ColorScheme } = {},
) {
	const onDeleted = overrides.onDeleted ?? jest.fn()
	const onClose = overrides.onClose ?? jest.fn()
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				overrides.scheme,
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(
						QueryClientProvider,
						{ client: queryClient },
						createElement(DeleteAccountSheet, { visible: true, onClose, onDeleted }),
					),
				),
			),
		)
	})
	activeRenderer = renderer
	activeQueryClient = queryClient
	return { renderer, onDeleted, onClose }
}

function submitButton(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findByProps({ accessibilityLabel: 'Supprimer définitivement' })
}

async function type(renderer: TestRenderer.ReactTestRenderer, value: string) {
	const input = renderer.root.findAllByType(TextInput)[0]
	await act(async () => {
		input?.props.onChangeText(value)
	})
}

// Nothing here is undoable, so the screen's job is to make the
// consequences legible before the gesture, and to make the gesture deliberate.
describe('DeleteAccountSheet', () => {
	it('spells out every consequence, including the two a reader would not assume', async () => {
		const { renderer } = await renderSheet()
		const text = renderer.root
			.findAllByType(Text)
			.map((node) => node.props.children)
			.filter((child): child is string => typeof child === 'string')
			.join(' | ')

		expect(text).toContain('immédiate et irréversible')
		// Anonymization happens even mid-Operation, and the deletion spans every
		// Organization: the two clauses a user would not expect.
		expect(text).toContain('pendant une Opération ouverte')
		expect(text).toContain('toutes vos organisations')
		expect(text).toContain('affectations en cours sont terminées')
	})

	it('keeps the destructive button disarmed until the word is typed', async () => {
		const { renderer } = await renderSheet()
		expect(submitButton(renderer).props.accessibilityState.disabled).toBe(true)

		await type(renderer, 'SUPPRIM')
		expect(submitButton(renderer).props.accessibilityState.disabled).toBe(true)

		await type(renderer, 'SUPPRIMER')
		expect(submitButton(renderer).props.accessibilityState.disabled).toBe(false)
	})

	it('does not call the server while disarmed', async () => {
		const { renderer } = await renderSheet()
		await act(async () => {
			submitButton(renderer).props.onPress()
		})
		expect(mockDeleteFn).not.toHaveBeenCalled()
	})

	it('hands off on success so the caller can sign out', async () => {
		mockDeleteFn.mockResolvedValue({ deleted: true })
		const { renderer, onDeleted } = await renderSheet()

		await type(renderer, 'SUPPRIMER')
		await act(async () => {
			submitButton(renderer).props.onPress()
		})

		expect(mockDeleteFn).toHaveBeenCalled()
		expect(onDeleted).toHaveBeenCalled()
	})

	// A refusal the user can act on: it has to name the
	// Organizations, which is why the server ships them in the error's data.
	it('names the Organizations when the caller is their last Admin, and deletes nothing', async () => {
		mockDeleteFn.mockRejectedValue(
			Object.assign(new Error('LAST_ADMIN'), {
				data: {
					lastAdminOrganizations: [
						{ organizationId: 'org-1', name: 'Secours du Val' },
						{ organizationId: 'org-2', name: 'Street Medical' },
					],
				},
			}),
		)
		const { renderer, onDeleted } = await renderSheet()

		await type(renderer, 'SUPPRIMER')
		await act(async () => {
			submitButton(renderer).props.onPress()
		})

		const message = renderer.root.findByProps({ testID: 'delete-account-last-admin' }).props
			.children as string
		expect(message).toContain('Secours du Val')
		expect(message).toContain('Street Medical')
		expect(onDeleted).not.toHaveBeenCalled()
	})

	it('reports an ordinary failure without claiming the account is gone', async () => {
		mockDeleteFn.mockRejectedValue(new Error('boom'))
		const { renderer, onDeleted } = await renderSheet()

		await type(renderer, 'SUPPRIMER')
		await act(async () => {
			submitButton(renderer).props.onPress()
		})

		const text = renderer.root
			.findAllByType(Text)
			.map((node) => node.props.children)
			.filter((child): child is string => typeof child === 'string')
			.join(' | ')
		expect(text).toContain('La suppression a échoué')
		expect(onDeleted).not.toHaveBeenCalled()
	})

	it('forgets the typed confirmation when reopened', async () => {
		const onClose = jest.fn()
		const { renderer } = await renderSheet({ onClose })

		await type(renderer, 'SUPPRIMER')
		const cancel = renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) => node.props.accessibilityLabel === undefined)
		await act(async () => {
			cancel?.props.onPress()
		})

		expect(onClose).toHaveBeenCalled()
		// Re-armed state must not survive a close — otherwise reopening lands on a
		// live destructive button.
		expect(submitButton(renderer).props.accessibilityState.disabled).toBe(true)
	})
})

// `account.deleteMyAccount` used to fire with no offline guard at all: react-
// query's default `networkMode: 'online'` pauses a mutation fired with no transport
// instead of failing it, so this button used to spin ("Supprimer définitivement" stuck
// pending) forever while the Liaison was down, then fire in silence the moment it came
// back — the worst possible surprise for an irreversible action.
describe('DeleteAccountSheet offline', () => {
	it('shows a readable message and never calls the server while the Liaison is lost', async () => {
		recordTransport(false)
		const { renderer } = await renderSheet()

		await type(renderer, 'SUPPRIMER')
		await act(async () => {
			submitButton(renderer).props.onPress()
		})

		expect(mockDeleteFn).not.toHaveBeenCalled()
		const text = renderer.root
			.findAllByType(Text)
			.map((node) => node.props.children)
			.filter((child): child is string => typeof child === 'string')
			.join(' | ')
		expect(text).toContain(
			'Aucune connexion au serveur pour l’instant. Réessayez une fois la Liaison rétablie.',
		)
	})

	it('deletes normally once the Liaison is established', async () => {
		mockDeleteFn.mockResolvedValue({ deleted: true })
		const { renderer, onDeleted } = await renderSheet()

		await type(renderer, 'SUPPRIMER')
		await act(async () => {
			submitButton(renderer).props.onPress()
		})

		expect(mockDeleteFn).toHaveBeenCalled()
		expect(onDeleted).toHaveBeenCalled()
	})
})

describe('DeleteAccountSheet, dark theme', () => {
	it('paints only dark colors', async () => {
		const renderer = (await renderSheet({ scheme: 'dark' })).renderer
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})
})
