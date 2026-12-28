import { createI18nInstance } from '@faufil/i18n'
import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import {
	createTestQueryClient,
	markAsRestored,
	observeQuery,
} from '../hooks/useRestoredCacheAge.test-harness'
import { palette } from '../theme'
import { RestoredCacheNotice } from './RestoredCacheNotice'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

async function render(queryClient: QueryClient, props: { variant?: 'default' | 'subtle' } = {}) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(RestoredCacheNotice, props),
				),
			),
		)
	})
	return renderer
}

describe('RestoredCacheNotice', () => {
	it('renders nothing when no query has been restored', async () => {
		const queryClient = createTestQueryClient()
		const renderer = await render(queryClient)

		expect(renderer.toJSON()).toBeNull()

		await act(() => renderer.unmount())
	})

	it('renders a plain factual line for a whitelisted query still exactly as restored', async () => {
		const queryKey: QueryKey = [['poi', 'list'], { input: { operationId: 'op-1' } }]
		const queryClient = createTestQueryClient()
		observeQuery(queryClient, queryKey)
		act(() => {
			queryClient.setQueryData(queryKey, [])
		})
		markAsRestored(queryClient)

		const renderer = await render(queryClient)

		const notice = renderer.root.findByProps({ testID: 'restored-cache-notice' })
		expect(typeof notice.props.children).toBe('string')
		expect(notice.props.children.length).toBeGreaterThan(0)
		// A plain fact, `polite`, posed on the Text itself: it's the surface
		// that appears/disappears, with no separate wrapping container.
		expect(notice.props.accessibilityLiveRegion).toBe('polite')

		await act(() => renderer.unmount())
	})

	it('disappears once a fetch has replaced the restored data — no user gesture', async () => {
		const queryKey: QueryKey = [['poi', 'list'], { input: { operationId: 'op-1' } }]
		const queryClient = createTestQueryClient()
		observeQuery(queryClient, queryKey)
		act(() => {
			queryClient.setQueryData(queryKey, [])
		})
		markAsRestored(queryClient)

		const renderer = await render(queryClient)
		expect(() => renderer.root.findByProps({ testID: 'restored-cache-notice' })).not.toThrow()

		await act(() => {
			queryClient.setQueryData(queryKey, [])
		})

		expect(
			renderer.root
				.findAllByType(Text)
				.some((node) => node.props.testID === 'restored-cache-notice'),
		).toBe(false)

		await act(() => renderer.unmount())
	})

	// "Moi" tab's discreet placement under the roster card: warm-500 since
	// (warm-400 before), 12px like the default line.
	it('renders the discreet "subtle" variant in warm-500, at 12px', async () => {
		const queryKey: QueryKey = [['poi', 'list'], { input: { operationId: 'op-1' } }]
		const queryClient = createTestQueryClient()
		observeQuery(queryClient, queryKey)
		act(() => {
			queryClient.setQueryData(queryKey, [])
		})
		markAsRestored(queryClient)

		const renderer = await render(queryClient, { variant: 'subtle' })

		const notice = renderer.root.findByProps({ testID: 'restored-cache-notice' })
		const merged = Object.assign({}, ...[notice.props.style].flat().filter(Boolean))
		expect(merged).toMatchObject({ color: palette.warm[500], fontSize: 12 })

		await act(() => renderer.unmount())
	})

	it('renders nothing for a restored query with no live observer', async () => {
		// Standing in for the notice mounted on a screen that doesn't itself observe
		// `poi.list` (e.g. MessagesScreen never queries it) — the exact false positive
		// the bug was about.
		const queryClient = createTestQueryClient()
		act(() => {
			queryClient.setQueryData([['poi', 'list'], { input: { operationId: 'op-1' } }], [])
		})
		markAsRestored(queryClient)

		const renderer = await render(queryClient)

		expect(renderer.toJSON()).toBeNull()

		await act(() => renderer.unmount())
	})
})
