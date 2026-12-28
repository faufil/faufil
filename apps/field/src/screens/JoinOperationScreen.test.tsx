import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import { ScrollView, Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { JoinOperationScreen } from './JoinOperationScreen'

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)

const linkFixture = {
	operationName: 'Marathon Paris',
	role: 'MEMBER',
	revokedAt: null,
	operationClosed: false,
}

// `undefined` (below, the offline-cold-start describe) makes the read
// genuinely `pending`, same precedent as OperationPickerScreen's own
// `mockListMineInitialData` toggle.
let mockLinkInitialData: typeof linkFixture | undefined = linkFixture
const mockJoinFn = jest.fn(() => Promise.resolve({}))

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		operationJoinLink: {
			get: {
				queryOptions: () => ({
					queryKey: ['join-link'],
					queryFn: () => Promise.resolve(linkFixture),
					initialData: mockLinkInitialData,
				}),
			},
			join: {
				mutationOptions: (opts?: Record<string, unknown>) => ({
					...(opts ?? {}),
					mutationFn: mockJoinFn,
				}),
			},
		},
		operationMember: {
			listMine: {
				queryKey: () => ['listMine'],
			},
		},
	}),
}))

const i18n = createI18nInstance('fr')

let activeRenderer: TestRenderer.ReactTestRenderer | null = null
let activeQueryClient: QueryClient | null = null

afterEach(async () => {
	if (activeRenderer) {
		const renderer = activeRenderer
		await act(async () => renderer.unmount())
	}
	// Otherwise the background refetch this screen's query fires on mount (real
	// `queryFn`, despite `initialData`) can settle after the test itself has finished,
	// tripping Jest's "trying to import a file after the environment has been torn
	// down" — same cleanup DeleteAccountSheet's own test file does for its mutation.
	activeQueryClient?.clear()
	activeRenderer = null
	activeQueryClient = null
	mockLinkInitialData = linkFixture
	mockJoinFn.mockClear()
	__resetLiaisonForTests()
})

async function renderScreen(scheme?: ColorScheme) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	activeQueryClient = queryClient
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				<I18nextProvider i18n={i18n}>
					<QueryClientProvider client={queryClient}>
						<JoinOperationScreen joinLinkId="link-1" onDone={jest.fn()} />
					</QueryClientProvider>
				</I18nextProvider>,
			),
		)
	})
	// Flush the background refetch (queryFn resolves, initialData was already there)
	// before returning control to the test, so `afterEach`'s unmount races nothing.
	await act(async () => {
		await Promise.resolve()
	})
	activeRenderer = renderer
	return renderer
}

// Same font-scaling overflow risk as the other pre-account entry screens:
// title, prompt and confirm/cancel buttons stacked under a card, no ScrollView.
describe('JoinOperationScreen scrolling', () => {
	it('wraps its content in a ScrollView so an oversized card remains scrollable', async () => {
		const renderer = await renderScreen()
		expect(renderer.root.findAllByType(ScrollView)).toHaveLength(1)
	})
})

function allTexts(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.filter((child): child is string => typeof child === 'string')
}

function confirmButton(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.find((el) => el.findAllByType(Text).some((t) => t.props.children === 'Rejoindre'))
}

// A cold start with no network used to leave this screen's own `link` read
// (`operationJoinLink.get`) spinning forever: `isPending` alone can't tell "loading"
// from "paused, nothing in flight" apart. Same precedent as OperationPickerScreen's
// own offline describe block.
describe('JoinOperationScreen offline cold start', () => {
	beforeEach(() => {
		mockLinkInitialData = undefined
		onlineManager.setOnline(false)
	})

	afterEach(() => {
		onlineManager.setOnline(true)
	})

	it('shows the paused placeholder instead of a perpetual spinner', async () => {
		const renderer = await renderScreen()
		expect(allTexts(renderer)).toContain('En attente de liaison')
	})
})

// `operationJoinLink.join` used to fire with no offline guard at all: react-
// query's default `networkMode: 'online'` pauses a mutation fired with no transport
// instead of failing it, so "Rejoindre" used to spin forever while the Liaison was
// down.
describe('JoinOperationScreen offline join', () => {
	it('shows a readable message and never calls the server while the Liaison is lost', async () => {
		recordTransport(false)
		const renderer = await renderScreen()

		await act(async () => {
			confirmButton(renderer)?.props.onPress()
		})

		expect(mockJoinFn).not.toHaveBeenCalled()
		expect(allTexts(renderer)).toContain(
			'Aucune connexion au serveur pour l’instant. Réessayez une fois la Liaison rétablie.',
		)
	})

	it('joins normally once the Liaison is established', async () => {
		const renderer = await renderScreen()

		await act(async () => {
			confirmButton(renderer)?.props.onPress()
			await Promise.resolve()
		})

		expect(mockJoinFn).toHaveBeenCalled()
	})

	it('shows a distinct message when the server refuses the join', async () => {
		mockJoinFn.mockImplementationOnce(() =>
			Promise.reject({ data: { httpStatus: 403, code: 'FORBIDDEN' } }),
		)
		const renderer = await renderScreen()

		await act(async () => {
			confirmButton(renderer)?.props.onPress()
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(allTexts(renderer)).toContain('Impossible de rejoindre l’Opération. Réessayez.')
	})
})

describe('JoinOperationScreen, dark theme', () => {
	it('paints only dark colors', async () => {
		const renderer = await renderScreen('dark')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})
})
