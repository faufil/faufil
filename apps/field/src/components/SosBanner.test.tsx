import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { SosView } from '../lib/sos-state'
import { SosBanner } from './SosBanner'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

async function render(view: SosView, props: Partial<Parameters<typeof SosBanner>[0]> = {}) {
	const onLift = jest.fn()
	const onDismissRefused = jest.fn()
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(SosBanner, { view, liftFailed: false, onLift, onDismissRefused, ...props }),
			),
		)
	})
	return { renderer, onLift, onDismissRefused }
}

function texts(renderer: TestRenderer.ReactTestRenderer): string {
	return renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.join(' | ')
}

describe('SosBanner', () => {
	it('renders nothing without a SOS', async () => {
		const { renderer } = await render({ kind: 'none' })
		expect(renderer.toJSON()).toBeNull()
	})

	it('says the SOS waits for the network, and does not claim it left', async () => {
		const { renderer } = await render({ kind: 'queued' })
		const out = texts(renderer)
		expect(out).toContain('SOS en attente de réseau')
		expect(out).not.toContain('SOS envoyé')
		expect(renderer.root.findAllByProps({ testID: 'sos-lift' })).toHaveLength(0)
	})

	it('shows "Pris en charge" once acknowledged', async () => {
		const { renderer } = await render({ kind: 'acknowledged', alertId: 'a1' })
		expect(texts(renderer)).toContain('SOS pris en charge')
	})

	it('lifts only after a confirmation', async () => {
		const { renderer, onLift } = await render({ kind: 'sent', alertId: 'a1' })
		expect(texts(renderer)).toContain('SOS envoyé')
		await act(async () => {
			renderer.root.findByProps({ testID: 'sos-lift' }).props.onPress()
		})
		expect(onLift).not.toHaveBeenCalled()
		await act(async () => {
			renderer.root.findByProps({ testID: 'sos-lift-confirm' }).props.onPress()
		})
		expect(onLift).toHaveBeenCalledWith('a1')
	})

	it('cancelling the confirmation lifts nothing', async () => {
		const { renderer, onLift } = await render({ kind: 'sent', alertId: 'a1' })
		await act(async () => {
			renderer.root.findByProps({ testID: 'sos-lift' }).props.onPress()
		})
		await act(async () => {
			renderer.root.findByProps({ testID: 'sos-lift-cancel' }).props.onPress()
		})
		expect(onLift).not.toHaveBeenCalled()
		expect(renderer.root.findAllByProps({ testID: 'sos-lift' }).length).toBeGreaterThan(0)
	})

	it('offers to dismiss a refused SOS', async () => {
		const { renderer, onDismissRefused } = await render({ kind: 'refused', entryId: 'e1' })
		expect(texts(renderer)).toContain('SOS non envoyé')
		await act(async () => {
			renderer.root.findByProps({ testID: 'sos-dismiss' }).props.onPress()
		})
		expect(onDismissRefused).toHaveBeenCalledWith('e1')
	})
})
