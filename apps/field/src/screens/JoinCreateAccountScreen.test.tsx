import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import { ScrollView, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { EntryError } from '../lib/entry-error'
import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { JoinCreateAccountScreen } from './JoinCreateAccountScreen'

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)

const linkFixture = {
	organizationName: 'Secours du Val',
	organizationLogoUrl: null,
	operationName: 'Marathon Paris',
	role: 'MEMBER',
	revokedAt: null,
	operationClosed: false,
}

jest.mock('../lib/server-profile', () => ({
	useServerProfile: () => ({ profile: { apiUrl: 'http://localhost:3002' } }),
}))

// `undefined` (the offline-cold-start describe below) makes the read
// genuinely `pending`, same precedent as OperationPickerScreen's own
// `mockListMineInitialData` toggle.
let mockLinkInitialData: typeof linkFixture | undefined = linkFixture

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
	// down" — same cleanup JoinOperationScreen's own test file does.
	activeQueryClient?.clear()
	activeRenderer = null
	activeQueryClient = null
	mockLinkInitialData = linkFixture
})

async function renderScreen(
	props: {
		magicLinkError?: EntryError | null
		onRetryMagicLink?: () => void
		scheme?: ColorScheme
	} = {},
) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	activeQueryClient = queryClient
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				props.scheme,
				<I18nextProvider i18n={i18n}>
					<QueryClientProvider client={queryClient}>
						<JoinCreateAccountScreen
							joinLinkId="link-1"
							onAbandon={jest.fn()}
							magicLinkError={props.magicLinkError}
							onRetryMagicLink={props.onRetryMagicLink}
						/>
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

// The same font-scaling overflow risk as the other pre-account entry
// screens: this form has a name field, an email field and a submit button stacked
// under a card, with no ScrollView to fall back on.
describe('JoinCreateAccountScreen scrolling', () => {
	it('wraps its content in a ScrollView so an oversized form remains scrollable', async () => {
		const renderer = await renderScreen()
		expect(renderer.root.findAllByType(ScrollView)).toHaveLength(1)
	})
})

// A cold start with no network used to leave this screen's own `link` read
// (`operationJoinLink.get`) spinning forever: `isPending` alone can't tell "loading"
// from "paused, nothing in flight" apart. Same precedent as OperationPickerScreen's
// own offline describe block.
describe('JoinCreateAccountScreen offline cold start', () => {
	beforeEach(() => {
		mockLinkInitialData = undefined
		onlineManager.setOnline(false)
	})

	afterEach(() => {
		onlineManager.setOnline(true)
	})

	it('shows the paused placeholder instead of a perpetual spinner', async () => {
		const renderer = await renderScreen()
		const texts = renderer.root
			.findAllByType(Text)
			.map((node) => node.props.children)
			.filter((child): child is string => typeof child === 'string')
		expect(texts).toContain('En attente de liaison')
	})
})

// A magic link opened offline used to leave the splash screen up forever
// (fixed in useMagicLinkDeepLink.ts). The acceptance criteria also ask for "une
// action de reprise" once the error surfaces here: a `transport` failure is the one
// magicLinkError family where nothing is known to have reached the server, so
// RootNavigator's `useMagicLinkDeepLink().retry` is offered as a "Réessayer" link.
describe('JoinCreateAccountScreen magic-link retry', () => {
	it('shows a "Réessayer" action for a transport magicLinkError and calls onRetryMagicLink', async () => {
		const onRetryMagicLink = jest.fn()
		const renderer = await renderScreen({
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
		const renderer = await renderScreen({
			magicLinkError: { family: 'dead-link' },
			onRetryMagicLink: jest.fn(),
		})

		expect(() => renderer.root.findByProps({ accessibilityLabel: 'Réessayer' })).toThrow()
	})
})

describe('JoinCreateAccountScreen, dark theme', () => {
	it('paints only dark colors', async () => {
		const renderer = await renderScreen({ scheme: 'dark' })
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})
})
