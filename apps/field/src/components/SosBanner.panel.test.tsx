import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { ConnectivityState } from '../lib/connectivity-state'
import type { SosView } from '../lib/sos-state'
import { SosBanner } from './SosBanner'

let mockConnectivity: ConnectivityState = { online: true, transport: 'wifi' }
jest.mock('../lib/connectivity', () => ({
	readConnectivity: () => Promise.resolve(mockConnectivity),
	onConnectivityChange: () => () => undefined,
}))

beforeEach(() => {
	mockConnectivity = { online: true, transport: 'wifi' }
})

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

function hosts(renderer: TestRenderer.ReactTestRenderer, testID: string) {
	return renderer.root.findAll(
		(node) => typeof node.type === 'string' && node.props.testID === testID,
	)
}

function texts(renderer: TestRenderer.ReactTestRenderer): string {
	return renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.join(' | ')
}

describe('SosBanner, the SOS panel', () => {
	it('says « pas encore reçu » while internet carries it, never « reçu »', async () => {
		const { renderer } = await render({ kind: 'queued' })
		const out = texts(renderer)
		expect(out).toContain('SOS pas encore reçu')
		expect(out).toContain('Envoi en Wi-Fi')
		expect(out).not.toContain('SOS reçu')
		expect(hosts(renderer, 'sos-row-internet-sending')).toHaveLength(1)
		expect(renderer.root.findAllByProps({ testID: 'sos-lift' })).toHaveLength(0)
	})
	it('says which try is in flight, « essai 3 »', async () => {
		const { renderer } = await render({ kind: 'queued', attempts: 3 })
		expect(texts(renderer)).toContain('Envoi en Wi-Fi, essai 3')
	})
	it('paints the red head with the SOS panel token, the maquette’s #b3000d', async () => {
		const { renderer } = await render({ kind: 'queued' })
		const [head] = hosts(renderer, 'sos-head-pending')
		const style = [head?.props.style].flat(Number.POSITIVE_INFINITY).filter(Boolean)
		const fill = Object.assign({}, ...style).backgroundColor
		expect(fill.toLowerCase()).toBe('#b3000d')
	})
	it('says « non parti » when no channel can carry it', async () => {
		mockConnectivity = { online: false, transport: 'other' }
		const { renderer } = await render({ kind: 'queued' })
		expect(texts(renderer)).toContain('SOS non parti')
		expect(texts(renderer)).toContain('Pas de réseau')
		expect(hosts(renderer, 'sos-row-internet-down')).toHaveLength(1)
	})
	it('says when the server received it', async () => {
		const receivedAt = new Date(2026, 11, 29, 15, 4).getTime()
		const { renderer } = await render({ kind: 'sent', alertId: 'a1', receivedAt })
		expect(texts(renderer)).toContain('SOS reçu à 15:04')
		expect(texts(renderer)).toContain('Reçu par internet')
	})
	it('ends no short panel line with a period', async () => {
		const { renderer } = await render({ kind: 'sent', alertId: 'a1', unconfirmed: true })
		expect(texts(renderer)).toContain('Dernier état reçu du serveur')
		expect(texts(renderer)).not.toMatch(/prévenue\.|serveur\./)
	})
	it('names who took it in hand', async () => {
		const { renderer } = await render({ kind: 'acknowledged', alertId: 'a1', by: 'Claire Vernet' })
		expect(texts(renderer)).toContain('SOS pris en charge')
		expect(texts(renderer)).toContain('Claire Vernet s’en occupe')
		expect(texts(renderer)).not.toContain('s’en occupe.')
	})
	it('announces each change of state', async () => {
		const { AccessibilityInfo, Platform } = jest.requireActual('react-native')
		const os = Platform.OS
		Platform.OS = 'ios'
		const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
		const { renderer } = await render({ kind: 'queued' })
		await act(async () => {
			renderer.update(
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(SosBanner, {
						view: { kind: 'sent', alertId: 'a1' },
						liftFailed: false,
						onLift: jest.fn(),
						onDismissRefused: jest.fn(),
					}),
				),
			)
		})
		const said = announce.mock.calls.map(([message]) => message)
		expect(said).toEqual(
			expect.arrayContaining([
				'SOS pas encore reçu. Envoi en Wi-Fi',
				'SOS reçu. La coordination est prévenue',
			]),
		)
		Platform.OS = os
	})
})
