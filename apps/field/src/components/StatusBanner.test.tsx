import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { StatusBannerKind } from '../lib/status-banners'
import { StatusBanner } from './StatusBanner'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

async function render(kinds: StatusBannerKind[]) {
	const onRetryLiaison = jest.fn()
	const onAllowLocation = jest.fn()
	const onResume = jest.fn()
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(StatusBanner, {
					kinds,
					liaisonDownForMs: 4 * 60_000,
					onRetryLiaison,
					onAllowLocation,
					onResume,
				}),
			),
		)
	})
	return { renderer, onRetryLiaison, onAllowLocation, onResume }
}

function texts(renderer: TestRenderer.ReactTestRenderer): string {
	return renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.join(' | ')
}

const byTestId = (renderer: TestRenderer.ReactTestRenderer, testID: string) =>
	renderer.root.findAll((node) => node.props.testID === testID && typeof node.type !== 'string')

describe('StatusBanner', () => {
	it('renders nothing when all is well', async () => {
		const { renderer } = await render([])
		expect(renderer.toJSON()).toBeNull()
	})

	it('shows one state with its own action', async () => {
		const { renderer, onRetryLiaison } = await render(['liaison-lost'])
		const out = texts(renderer)
		expect(out).toContain('Liaison perdue')
		expect(out).toContain('Depuis 4 min')
		await act(() => byTestId(renderer, 'status-banner-action-liaison-lost')[0].props.onPress())
		expect(onRetryLiaison).toHaveBeenCalled()
	})

	it('shows one banner, « +1 » and « Voir » when two states hold', async () => {
		const { renderer } = await render(['liaison-lost', 'moyen-unavailable'])
		expect(byTestId(renderer, 'status-banner-liaison-lost')).toHaveLength(1)
		expect(byTestId(renderer, 'status-banner-moyen-unavailable')).toHaveLength(0)
		expect(texts(renderer)).toContain('+1')
		expect(texts(renderer)).toContain('Voir')
	})

	it('opens the others, in order, with their actions, on « Voir »', async () => {
		const { renderer, onResume } = await render(['location-denied', 'moyen-unavailable', 'closed'])
		await act(() => byTestId(renderer, 'status-banner-toggle')[0].props.onPress())
		const rows = renderer.root
			.findAll(
				(node) =>
					typeof node.props.testID === 'string' &&
					/^status-banner-(liaison-lost|location-denied|moyen-unavailable|closed)$/.test(
						node.props.testID,
					) &&
					typeof node.type !== 'string',
			)
			.map((node) => node.props.testID)
		expect(rows).toEqual([
			'status-banner-location-denied',
			'status-banner-moyen-unavailable',
			'status-banner-closed',
		])
		await act(() => byTestId(renderer, 'status-banner-action-moyen-unavailable')[0].props.onPress())
		expect(onResume).toHaveBeenCalled()
		expect(byTestId(renderer, 'status-banner-action-closed')).toHaveLength(0)
		expect(texts(renderer)).toContain('Masquer')
	})

	it('keeps the gravest state’s own action once the others are open', async () => {
		const { renderer, onAllowLocation } = await render(['location-denied', 'moyen-unavailable'])
		expect(byTestId(renderer, 'status-banner-action-location-denied')).toHaveLength(0)
		await act(() => byTestId(renderer, 'status-banner-toggle')[0].props.onPress())
		const allow = byTestId(renderer, 'status-banner-action-location-denied')
		expect(allow.length).toBeGreaterThan(0)
		await act(() => allow[0].props.onPress())
		expect(onAllowLocation).toHaveBeenCalled()
		expect(texts(renderer)).toContain('Masquer')
	})
})
