import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { SosApi } from '../hooks/useSos'
import type { SosHoldApi } from '../hooks/useSosHold'
import type { SosView } from '../lib/sos-state'
import { MapSosSlot } from './MapSosSlot'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

const hold: SosHoldApi = {
	phase: { kind: 'idle' } as SosHoldApi['phase'],
	press: jest.fn(),
	release: jest.fn(),
	buttonFrame: null,
	measure: jest.fn(),
}

async function render(view: SosView) {
	const sos: SosApi = {
		view,
		enabled: true,
		raise: jest.fn(),
		lift: jest.fn(async () => undefined),
		liftFailed: false,
		dismissRefused: jest.fn(async () => undefined),
		liftedNotice: { shown: false, dismiss: jest.fn() },
	}
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			createElement(I18nextProvider, { i18n }, createElement(MapSosSlot, { sos, hold })),
		)
	})
	return renderer
}

// Outermost match only: a Pressable passes its testID down to the host View it renders.
const byTestId = (renderer: TestRenderer.ReactTestRenderer, testID: string) =>
	renderer.root.findAll(
		(node) => node.props.testID === testID && node.parent?.props.testID !== testID,
	)

function texts(renderer: TestRenderer.ReactTestRenderer): string {
	return renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.join(' | ')
}

describe('MapSosSlot', () => {
	it('is the hold-to-send button while no SOS is open', async () => {
		const renderer = await render({ kind: 'none' })
		expect(byTestId(renderer, 'sos-button')).toHaveLength(1)
		expect(byTestId(renderer, 'sos-state-button')).toHaveLength(0)
	})

	it('reads « Envoyé » once the SOS is open, and opens its state', async () => {
		const renderer = await render({ kind: 'sent', alertId: 'a1' })
		expect(byTestId(renderer, 'sos-button')).toHaveLength(0)
		const button = byTestId(renderer, 'sos-state-button')[0]
		expect(button.props.accessibilityLabel).toBe('SOS envoyé, ouvrir')
		expect(texts(renderer)).toContain('Envoyé')
		await act(() => button.props.onPress())
		expect(byTestId(renderer, 'sos-banner')).toHaveLength(1)
		expect(byTestId(renderer, 'sos-lift')).toHaveLength(1)
	})

	it('never says « Envoyé » while the SOS waits for the network', async () => {
		const renderer = await render({ kind: 'queued' })
		expect(texts(renderer)).toContain('En attente')
		expect(texts(renderer)).not.toContain('Envoyé')
	})
})
